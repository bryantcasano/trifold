"""Local single-writer Sheets adapter. Values are literal strings throughout."""

from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from fastapi import HTTPException
import httpx

API = "https://sheets.googleapis.com/v4/spreadsheets"
SCHEMA = json.loads(
    (Path(__file__).resolve().parents[1] / "docs/schema.json").read_text()
)
HEAD = {tab: [s.rstrip("?") for s in fields] for tab, fields in SCHEMA.items()}


def stamp():
    return datetime.now(timezone.utc).isoformat()


def stable(s):
    return str(uuid5(NAMESPACE_URL, "trifold:" + s))


def rows(values):
    return [
        {"values": [{"userEnteredValue": {"stringValue": str(v)}} for v in row]}
        for row in values
    ]


def initial(owner, wallets, expenses, incomes):
    data = {k: [v] for k, v in HEAD.items()}
    data["Meta"].append(["1", owner, "PHP", "Asia/Manila", "0", stamp()])
    for (uid, name), kind in zip(
        wallets.items(), ["EWALLET", "BANK", "CASH", "SAVINGS", "CREDIT_CARD"]
    ):
        data["Wallets"].append(
            [
                uid,
                owner,
                name,
                kind,
                "PHP",
                "",
                "",
                "",
                "",
                "",
                "",
                "TRUE",
                "ACTIVE",
                "1",
            ]
        )
        data["Accounts"].append(
            [
                uid,
                owner,
                "LIABILITY" if kind == "CREDIT_CARD" else "ASSET",
                uid,
                "",
                "PHP",
                "ACTIVE",
            ]
        )
    for kind, names in [("EXPENSE", expenses), ("INCOME", incomes)]:
        for name in names:
            cid = stable(name)
            data["Categories"].append([cid, "", name, kind, "", "", "ACTIVE", "1"])
            data["Accounts"].append(
                [stable(kind + "/" + name), owner, kind, "", cid, "PHP", "ACTIVE"]
            )
    return data


def project(data, event):
    """Replayable commands plus normalized rows for audit and portability."""
    uid, rev = event["id"], str(event["revision"])
    now, key = event["time"], event["key"]
    owner = data["Meta"][1][1]
    raw = json.dumps(event, sort_keys=True, separators=(",", ":"))
    version = len(data["Settings"])
    data["Settings"].append(["event/" + key, raw, str(version)])
    data["Meta"][1][4:] = [str(version), now]
    data["Requests"].append([key, event["hash"], uid, rev, now])
    data["AuditLog"].append(
        [
            stable(key),
            "Budget" if "budget" in event else "Transaction",
            uid,
            rev,
            event["action"],
            owner,
            now,
            sha256(raw.encode()).hexdigest(),
        ]
    )
    if "budget" in event:
        b = event["budget"]
        data["Budgets"].append(
            [
                uid,
                stable(b["category"]),
                "",
                b["start"],
                b["end"],
                b["amount_minor"],
                "80",
                rev,
            ]
        )
        return
    e = event["entry"]
    data["Transactions"].append(
        [
            uid,
            rev,
            e["kind"],
            e["effective_date"],
            "",
            "PHP",
            "",
            e["notes"],
            "",
            event["action"],
            "manual",
            "",
            now,
        ]
    )
    for i, (account, amount) in enumerate(event["lines"].items(), 1):
        data["Postings"].append(
            [
                stable(key + str(i)),
                uid,
                rev,
                stable(account) if "/" in account else account,
                str(amount),
                "PHP",
                str(i),
                "",
            ]
        )


class Sheet:
    def __init__(self, token, file_id):
        self.url = API + "/" + file_id
        self.headers = {"Authorization": "Bearer " + token}

    def call(self, method, suffix, **kwargs):
        try:
            r = httpx.request(
                method, self.url + suffix, headers=self.headers, timeout=25, **kwargs
            )
            if r.status_code == 401:
                raise HTTPException(401, "SIGN_IN_AGAIN")
            r.raise_for_status()
            return r.json()
        except (httpx.HTTPError, ValueError):
            raise HTTPException(
                503, "SHEETS_UNAVAILABLE_REFRESH_BEFORE_RETRY"
            ) from None

    @classmethod
    def create(cls, token, data):
        client = cls(token, "")
        client.url = API
        payload = {
            "properties": {"title": "Trifold - Database", "timeZone": "Asia/Manila"},
            "sheets": [],
        }
        for i, (tab, values) in enumerate(data.items(), 1):
            payload["sheets"].append(
                {
                    "properties": {
                        "title": tab,
                        "sheetId": i,
                        "gridProperties": {"frozenRowCount": 1},
                    },
                    "data": [{"rowData": rows(values)}],
                }
            )
        return client.call("POST", "", json=payload)["spreadsheetId"]

    def read(self):
        result = self.call(
            "GET",
            "/values:batchGet",
            params={"ranges": list(HEAD), "valueRenderOption": "FORMULA"},
        )
        data = {}
        for tab, part in zip(HEAD, result.get("valueRanges", [])):
            data[tab] = [
                r + [""] * (len(HEAD[tab]) - len(r)) for r in part.get("values", [])
            ]
        return data

    def commit(self, before, after):
        # A repeated or competing version cannot add the same named range twice.
        version = after["Meta"][1][4]
        requests = [
            {
                "addNamedRange": {
                    "namedRange": {
                        "name": "Trifold_version_" + version,
                        "range": {
                            "sheetId": 1,
                            "startRowIndex": 1,
                            "endRowIndex": 2,
                            "startColumnIndex": 4,
                            "endColumnIndex": 5,
                        },
                    }
                }
            }
        ]
        for i, tab in enumerate(HEAD, 1):
            start = 1 if tab == "Meta" else len(before[tab])
            added = after[tab][start:]
            if not added:
                continue
            if tab != "Meta":
                requests.append(
                    {
                        "appendCells": {
                            "sheetId": i,
                            "rows": rows(added),
                            "fields": "userEnteredValue",
                        }
                    }
                )
            else:
                requests.append(
                    {
                        "updateCells": {
                            "start": {"sheetId": i, "rowIndex": 1, "columnIndex": 0},
                            "rows": rows(added),
                            "fields": "userEnteredValue",
                        }
                    }
                )
        self.call("POST", ":batchUpdate", json={"requests": requests})
        if self.read() != after:
            raise HTTPException(503, "LEDGER_VERIFICATION_FAILED")
