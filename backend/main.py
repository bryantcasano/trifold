"""Single-owner local ledger. All financial amounts cross the API as strings."""

from copy import deepcopy
import json
from hashlib import sha256
from fastapi import Request
import access
import sheets
from datetime import date, datetime, timedelta
from threading import RLock
from typing import Annotated, Literal, Protocol
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

WALLETS = {
    str(UUID(int=i)): name
    for i, name in enumerate(["GCash", "Bank", "Cash", "Savings", "Credit card"], 1)
}
CATEGORIES = [
    "Food & Dining",
    "Transport",
    "Groceries",
    "Bills & Utilities",
    "Entertainment",
    "Health",
    "Housing",
    "Shopping",
    "Travel",
    "Other",
]
INCOME = ["Salary", "Interest", "Gift", "Other income"]
Key = Annotated[UUID, Header(alias="Idempotency-Key")]
Match = Annotated[str, Header(alias="If-Match")]


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    kind: Literal["EXPENSE", "INCOME", "TRANSFER"]
    amount_minor: str = Field(pattern=r"^[1-9][0-9]{0,11}$")
    currency: Literal["PHP"] = "PHP"
    wallet_id: str
    destination_wallet_id: str | None = None
    category: str | None = None
    effective_date: date
    notes: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def validate_accounts(self):
        if self.wallet_id not in WALLETS:
            raise ValueError("Unknown wallet")
        dest = self.destination_wallet_id
        if self.kind == "TRANSFER":
            if (
                dest not in WALLETS
                or dest == self.wallet_id
                or self.category is not None
            ):
                raise ValueError("Choose distinct wallets without a category")
        elif dest is not None or self.category not in (
            INCOME if self.kind == "INCOME" else CATEGORIES
        ):
            raise ValueError("Invalid category or destination")
        return self

    def postings(self):
        amount = int(self.amount_minor) * (1 if self.kind == "INCOME" else -1)
        other = self.destination_wallet_id or self.kind + "/" + self.category
        return {self.wallet_id: amount, other: -amount}


class Repository(Protocol):
    def snapshot(self) -> dict: ...
    def change(
        self,
        key: UUID,
        entry: Entry | None,
        uid: UUID | None = None,
        match: str | None = None,
    ) -> dict: ...


class DemoRepository:
    def __init__(self, seed=True):
        self.lock = RLock()
        self.requests = {}
        self.history = {}
        self.budgets = {}
        self.opening = dict.fromkeys(WALLETS, 0)
        if not seed:
            return
        g, b, *_ = WALLETS
        self.opening = dict(zip(WALLETS, [385000, 9500000, 275000, 5600000, -1000000]))
        today = datetime.now(ZoneInfo("Asia/Manila")).date()
        previous = max(today.replace(day=1), today - timedelta(days=1))
        for day, src, dest, cat, value, note in [
            (previous, g, None, "Groceries", "100000", "Weekly groceries"),
            (previous, b, g, None, "200000", "From bank"),
            (today, g, None, "Transport", "16500", "Grab"),
            (today, g, None, "Food & Dining", "18500", "Lunch"),
        ]:
            self.change(
                uuid4(),
                Entry(
                    kind="TRANSFER" if dest else "EXPENSE",
                    wallet_id=src,
                    destination_wallet_id=dest,
                    effective_date=day,
                    category=cat,
                    amount_minor=value,
                    notes=note,
                ),
            )

    def change(self, key, entry, uid=None, match=None, restoring=False):
        with self.lock:
            command = (uid, match, entry, restoring)
            if key in self.requests:
                old, result = self.requests[key]
                if old != command:
                    raise HTTPException(409, "IDEMPOTENCY_CONFLICT")
                return result
            if uid is not None:
                if uid not in self.history or (
                    (self.history[uid][-1]["status"] == "VOID") != restoring
                ):
                    raise HTTPException(404, "RESOURCE_NOT_FOUND")
                if match != f'"{len(self.history[uid])}"':
                    raise HTTPException(412, "REVISION_CONFLICT")
            uid = uid or uuid4()
            revisions = self.history.setdefault(uid, [])
            lines = entry.postings() if entry else {}
            if sum(lines.values()):
                raise ValueError("Unbalanced transaction")
            result = dict(
                id=str(uid),
                revision=len(revisions) + 1,
                status="POSTED" if entry else "VOID",
                postings={k: str(v) for k, v in lines.items()},
                **(entry.model_dump(mode="json") if entry else {}),
            )
            revisions.append(result)
            self.requests[key] = (command, result)
            return result

    def snapshot(self):
        with self.lock:
            active = [
                v[-1] for v in self.history.values() if v[-1]["status"] == "POSTED"
            ]
            wallets = []
            for k, name in WALLETS.items():
                value = self.opening[k] + sum(
                    int(t["postings"].get(k, 0)) for t in active
                )
                wallets.append(
                    dict(
                        id=k,
                        name=name,
                        balance_minor=str(value),
                        opening_minor=str(self.opening[k]),
                    )
                )
            return dict(
                wallets=wallets,
                transactions=active[::-1],
                expenses=CATEGORIES,
                incomes=INCOME,
                budgets=list(self.budgets.values()),
                mode="demo",
            )


class Budget(BaseModel):
    category: str
    month: str = Field(pattern=r"^[1-9]\d{3}-(0[1-9]|1[0-2])$")
    amount_minor: str = Field(pattern=r"^[1-9][0-9]{0,11}$")

    @model_validator(mode="after")
    def validate_category(self):
        if self.category not in CATEGORIES or self.month == "9999-12":
            raise ValueError("Invalid budget")
        return self


def replay_event(repository, event):
    uid = UUID(event["id"])
    if "budget" in event:
        b = event["budget"]
        repository.budgets[(b["category"], b["start"][:7])] = b
        return
    entry = Entry.model_validate(event["entry"])
    if event["action"] == "VOID":
        entry = None
    rev = event["revision"]
    if rev == 1:
        if uid in repository.history or entry is None:
            raise ValueError()
        result = repository.change(UUID(event["key"]), entry)
        repository.history[uid] = repository.history.pop(UUID(result["id"]))
        result["id"] = str(uid)
    else:
        result = repository.change(
            UUID(event["key"]),
            entry,
            uid,
            f'"{rev - 1}"',
            repository.history[uid][-1]["status"] == "VOID",
        )
    if result["postings"] != event["lines"] or result["revision"] != rev:
        raise ValueError()


class SheetsRepository:
    def __init__(self, client, owner):
        self.client = client
        self.owner = owner

    def load(self):
        data = self.client.read()
        expected = sheets.initial(self.owner, WALLETS, CATEGORIES, INCOME)
        ledger = DemoRepository(seed=False)
        try:
            expected["Meta"][1][-1] = data["Meta"][1][-1]
            for _, raw, _ in data["Settings"][1:]:
                event = json.loads(raw)
                replay_event(ledger, event)
                sheets.project(expected, event)
            if data != expected:
                raise ValueError()
        except (
            KeyError,
            IndexError,
            ValueError,
            TypeError,
            HTTPException,
            AttributeError,
        ):
            raise HTTPException(503, "LEDGER_INTEGRITY_ERROR") from None
        return data, ledger

    def snapshot(self):
        with writer:
            _, ledger = self.load()
            return {**ledger.snapshot(), "mode": "google"}

    def change(self, key, entry, uid=None, match=None, restoring=False):
        with writer:
            before, ledger = self.load()
            if key in ledger.requests:
                return ledger.change(key, entry, uid, match, restoring)
            if any(row[0] == str(key) for row in before["Requests"][1:]):
                raise HTTPException(409, "IDEMPOTENCY_CONFLICT")
            last = ledger.history.get(uid, [{}])[-1]
            result = ledger.change(key, entry, uid, match, restoring)
            payload = (
                entry.model_dump(mode="json")
                if entry
                else {k: last[k] for k in Entry.model_fields}
            )
            command = json.dumps(
                [str(uid), match, payload, result["status"]], sort_keys=True
            )
            event = dict(
                key=str(key),
                id=result["id"],
                revision=result["revision"],
                time=sheets.stamp(),
                entry=payload,
                lines=result["postings"],
                action=result["status"],
                hash=sha256(command.encode()).hexdigest(),
            )
            after = deepcopy(before)
            sheets.project(after, event)
            self.client.commit(before, after)
            return result

    def budget(self, key, b):
        with writer:
            before, ledger = self.load()
            digest = sha256(b.model_dump_json().encode()).hexdigest()
            for row in before["Requests"][1:]:
                if row[0] == str(key):
                    if row[1] != digest:
                        raise HTTPException(409, "IDEMPOTENCY_CONFLICT")
                    return {"ok": True}
            value = budget_value(ledger, b)
            event = dict(
                key=str(key),
                id=sheets.stable(b.category + b.month),
                revision=value["revision"],
                time=sheets.stamp(),
                action="SET",
                budget=value,
                hash=digest,
            )
            after = deepcopy(before)
            sheets.project(after, event)
            self.client.commit(before, after)
            return {"ok": True}


def budget_value(ledger, b):
    k = (b.category, b.month)
    start = date.fromisoformat(b.month + "-01")
    end = (start + timedelta(days=32)).replace(day=1)
    return dict(
        category=b.category,
        amount_minor=b.amount_minor,
        start=str(start),
        end=str(end),
        revision=ledger.budgets.get(k, {}).get("revision", 0) + 1,
    )


writer = RLock()
repo = DemoRepository(seed=not access.LIVE)
app = FastAPI(title="Trifold API", version="0.2.0")
access.install(app)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
)


def current(request):
    if not access.LIVE:
        return repo
    uid, token = access.owner(request)
    return SheetsRepository(sheets.Sheet(token, access.file_id(uid)), uid)


@app.post("/api/v1/setup")
def setup(request: Request):
    if not access.LIVE:
        raise HTTPException(404)
    uid, token = access.owner(request)
    with writer:
        path = access.pointer(uid)
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        try:
            handle = path.open("x")
        except FileExistsError:
            raise HTTPException(409, "WORKBOOK_ALREADY_REQUESTED") from None
        with handle:
            # A pending pointer blocks duplicate creates after an ambiguous timeout.
            path.chmod(0o600)
            new = sheets.Sheet.create(
                token, sheets.initial(uid, WALLETS, CATEGORIES, INCOME)
            )
            handle.write(new)
        return {"ok": True}


@app.get("/api/v1/dashboard")
def dashboard(request: Request):
    return current(request).snapshot()


@app.post("/api/v1/transactions", status_code=201)
def create(request: Request, entry: Entry, key: Key):
    return current(request).change(key, entry)


@app.patch("/api/v1/transactions/{uid}")
def revise(request: Request, uid: UUID, entry: Entry, key: Key, match: Match):
    return current(request).change(key, entry, uid, match)


@app.delete("/api/v1/transactions/{uid}")
def void(request: Request, uid: UUID, key: Key, match: Match):
    return current(request).change(key, None, uid, match)


@app.put("/api/v1/budgets")
def budget(request: Request, b: Budget, key: Key):
    target = current(request)
    if isinstance(target, SheetsRepository):
        return target.budget(key, b)
    with writer:
        if key in target.requests:
            if target.requests[key][0] != b:
                raise HTTPException(409, "IDEMPOTENCY_CONFLICT")
        else:
            target.budgets[(b.category, b.month)] = budget_value(target, b)
            target.requests[key] = (b, {"ok": True})
        return {"ok": True}


@app.post("/api/v1/transactions/{uid}/restore")
def restore(request: Request, uid: UUID, key: Key, match: Match):
    target = current(request)
    with writer:
        ledger = target if target is repo else target.load()[1]
        with ledger.lock:
            history = ledger.history.get(uid, [])
            if len(history) < 2:
                raise HTTPException(404, "RESOURCE_NOT_FOUND")
            if history[-1]["status"] != "VOID":
                if (
                    key in ledger.requests
                    and ledger.requests[key][1].get("id") == str(uid)
                    and ledger.requests[key][0][1] == match
                    and ledger.requests[key][0][3]
                ):
                    return ledger.requests[key][1]
                raise HTTPException(412, "REVISION_CONFLICT")
            original = Entry.model_validate(
                {k: history[-2][k] for k in Entry.model_fields}
            )
            return target.change(key, original, uid, match, True)
