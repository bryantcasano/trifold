"""Single-owner local demo. All financial amounts cross the API as strings."""
from datetime import date, datetime, timedelta
from threading import RLock
from typing import Annotated, Literal, Protocol
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

WALLETS = {str(UUID(int=i)): name for i, name in enumerate(
    ['GCash', 'Bank', 'Cash', 'Savings', 'Credit card'], 1)}
CATEGORIES = ['Food & Dining', 'Transport', 'Groceries', 'Bills & Utilities',
              'Entertainment', 'Health', 'Housing', 'Shopping', 'Travel', 'Other']
INCOME = ['Salary', 'Interest', 'Gift', 'Other income']
Key = Annotated[UUID, Header(alias='Idempotency-Key')]
Match = Annotated[str, Header(alias='If-Match')]


class Entry(BaseModel):
    model_config = ConfigDict(extra='forbid', frozen=True)
    kind: Literal['EXPENSE', 'INCOME', 'TRANSFER']
    amount_minor: str = Field(pattern=r'^[1-9][0-9]{0,11}$')
    currency: Literal['PHP'] = 'PHP'
    wallet_id: str
    destination_wallet_id: str | None = None
    category: str | None = None
    effective_date: date
    notes: str = Field(default='', max_length=200)

    @model_validator(mode='after')
    def validate_accounts(self):
        if self.wallet_id not in WALLETS:
            raise ValueError('Unknown wallet')
        dest = self.destination_wallet_id
        if self.kind == 'TRANSFER':
            if dest not in WALLETS or dest == self.wallet_id or self.category is not None:
                raise ValueError('Choose distinct wallets without a category')
        elif dest is not None or self.category not in (INCOME if self.kind == 'INCOME' else CATEGORIES):
            raise ValueError('Invalid category or destination')
        return self

    def postings(self):
        amount = int(self.amount_minor) * (1 if self.kind == 'INCOME' else -1)
        other = self.destination_wallet_id or self.kind + '/' + self.category
        return {self.wallet_id: amount, other: -amount}


class Repository(Protocol):
    def snapshot(self) -> dict: ...
    def change(self, key: UUID, entry: Entry | None, uid: UUID | None = None,
               match: str | None = None) -> dict: ...


class DemoRepository:
    def __init__(self):
        self.lock = RLock()
        self.requests = {}
        self.history = {}
        g, b, *_ = WALLETS
        self.opening = dict(zip(WALLETS, [385000, 9500000, 275000, 5600000, -1000000]))
        today = datetime.now(ZoneInfo('Asia/Manila')).date()
        previous = max(today.replace(day=1), today - timedelta(days=1))
        for day, src, dest, cat, value, note in [
            (previous, g, None, 'Groceries', '100000', 'Weekly groceries'),
            (previous, b, g, None, '200000', 'From bank'),
            (today, g, None, 'Transport', '16500', 'Grab'),
            (today, g, None, 'Food & Dining', '18500', 'Lunch')]:
            self.change(uuid4(), Entry(kind='TRANSFER' if dest else 'EXPENSE',
                        wallet_id=src, destination_wallet_id=dest, effective_date=day,
                        category=cat, amount_minor=value, notes=note))

    def change(self, key, entry, uid=None, match=None):
        with self.lock:
            command = (uid, match, entry)
            if key in self.requests:
                old, result = self.requests[key]
                if old != command:
                    raise HTTPException(409, 'IDEMPOTENCY_CONFLICT')
                return result
            if uid is not None:
                if uid not in self.history or self.history[uid][-1]['status'] == 'VOID':
                    raise HTTPException(404, 'RESOURCE_NOT_FOUND')
                if match != f'"{len(self.history[uid])}"':
                    raise HTTPException(412, 'REVISION_CONFLICT')
            uid = uid or uuid4()
            revisions = self.history.setdefault(uid, [])
            lines = entry.postings() if entry else {}
            if sum(lines.values()):
                raise ValueError('Unbalanced transaction')
            result = dict(id=str(uid), revision=len(revisions)+1,
                          status='POSTED' if entry else 'VOID',
                          postings={k: str(v) for k, v in lines.items()},
                          **(entry.model_dump(mode='json') if entry else {}))
            revisions.append(result)
            self.requests[key] = (command, result)
            return result

    def snapshot(self):
        with self.lock:
            active = [v[-1] for v in self.history.values() if v[-1]['status'] == 'POSTED']
            wallets = []
            for k, name in WALLETS.items():
                value = self.opening[k] + sum(int(t['postings'].get(k, 0)) for t in active)
                wallets.append(dict(id=k, name=name, balance_minor=str(value),
                                    opening_minor=str(self.opening[k])))
            return dict(wallets=wallets, transactions=active[::-1],
                        expenses=CATEGORIES, incomes=INCOME, mode='demo')


repo: Repository = DemoRepository()
app = FastAPI(title='Trifold API', version='0.1.0')
app.add_middleware(TrustedHostMiddleware, allowed_hosts=['127.0.0.1', 'localhost', 'testserver'])


@app.get('/api/v1/dashboard')
def dashboard():
    return repo.snapshot()


@app.post('/api/v1/transactions', status_code=201)
def create(entry: Entry, key: Key):
    return repo.change(key, entry)


@app.patch('/api/v1/transactions/{uid}')
def revise(uid: UUID, entry: Entry, key: Key, match: Match):
    return repo.change(key, entry, uid, match)


@app.delete('/api/v1/transactions/{uid}')
def void(uid: UUID, key: Key, match: Match):
    return repo.change(key, None, uid, match)
