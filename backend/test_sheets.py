import os

os.environ["TRIFOLD_MODE"] = "demo"
from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from fastapi import HTTPException
import main as m
import sheets
import access


class MemorySheet(sheets.Sheet):
    def __init__(self):
        self.values = sheets.initial("owner", m.WALLETS, m.CATEGORIES, m.INCOME)
        self.names = set()
        self.drop = False

    def call(self, method, suffix, **kwargs):
        if method == "GET":
            return {
                "valueRanges": [{"values": v} for v in deepcopy(self.values).values()]
            }
        assert suffix == ":batchUpdate"
        for req in kwargs["json"]["requests"]:
            if "addNamedRange" in req:
                name = req["addNamedRange"]["namedRange"]["name"]
                if name in self.names:
                    raise HTTPException(503)
                self.names.add(name)
                continue
            op = next(iter(req.values()))
            tab = list(self.values)[(op.get("start") or op)["sheetId"] - 1]
            values = [
                [cell["userEnteredValue"]["stringValue"] for cell in row["values"]]
                for row in op["rows"]
            ]
            if tab == "Meta":
                self.values[tab][1:] = values
            else:
                self.values[tab].extend(values)
        if self.drop:
            self.drop = False
            raise HTTPException(503)


class SheetsTests(TestCase):
    def setUp(self):
        self.store = MemorySheet()
        self.repo = m.SheetsRepository(self.store, "owner")
        self.entry = m.Entry(
            wallet_id=next(iter(m.WALLETS)),
            category="Food & Dining",
            kind="EXPENSE",
            notes="=1+1",
            amount_minor="18500",
            effective_date="2026-06-15",
        )

    def test_timeout_replay_edit_void(self):
        key = uuid4()
        self.store.drop = True
        with self.assertRaises(HTTPException):
            self.repo.change(key, self.entry)
        saved = self.repo.change(key, self.entry)
        self.assertEqual(len(self.store.values["Transactions"]), 2)
        self.assertEqual(self.repo.snapshot()["wallets"][0]["balance_minor"], "-18500")
        self.assertEqual(self.store.values["Transactions"][1][7], "=1+1")
        uid = m.UUID(saved["id"])
        self.repo.change(
            uuid4(), self.entry.model_copy(update={"amount_minor": "250"}), uid, '"1"'
        )
        self.repo.change(uuid4(), None, uid, '"2"')
        self.assertEqual(self.repo.snapshot()["transactions"], [])
        self.assertEqual(len(self.store.values["AuditLog"]), 4)

    def test_tamper_and_owner(self):
        self.repo.change(uuid4(), self.entry)
        with self.assertRaises(HTTPException):
            m.SheetsRepository(self.store, "other").snapshot()
        self.store.values["Postings"][1][4] = "-1"
        with self.assertRaises(HTTPException):
            self.repo.snapshot()

    def test_budget(self):
        b = m.Budget(category="Transport", amount_minor="450000", month="2026-12")
        k = uuid4()
        for _ in range(2):
            self.repo.budget(k, b)
        self.assertEqual(self.repo.snapshot()["budgets"][0]["end"], "2027-01-01")
        self.assertEqual(len(self.store.values["Budgets"]), 2)

    def test_stale_version(self):
        initial = deepcopy(self.store.values)
        self.repo.change(uuid4(), self.entry)
        with self.assertRaises(HTTPException):
            self.store.commit(initial, self.store.values)

    def test_undo(self):
        with patch.object(m, "current", return_value=self.repo):
            c = TestClient(m.app)
            uid = self.repo.change(uuid4(), self.entry)["id"]
            path = "/api/v1/transactions/" + uid
            headers = {"Idempotency-Key": str(uuid4()), "If-Match": '"1"'}
            self.assertEqual(c.delete(path, headers=headers).status_code, 200)
            headers = {"Idempotency-Key": str(uuid4()), "If-Match": '"2"'}
            for _ in range(2):
                self.assertEqual(
                    c.post(path + "/restore", headers=headers).status_code, 200
                )
            self.assertEqual(self.repo.snapshot()["transactions"][0]["revision"], 3)

    def test_gate(self):
        c = TestClient(m.app)
        with patch.object(access, "LIVE", True):
            self.assertEqual(c.get("/api/v1/dashboard").status_code, 401)
            self.assertEqual(c.post("/api/v1/setup").status_code, 403)
            self.assertEqual(
                c.post("/api/v1/setup", headers={"origin": access.ORIGIN}).status_code,
                401,
            )

    def test_private_setup(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path

        with (
            TemporaryDirectory() as tmp,
            patch.object(access, "LIVE", True),
            patch.object(access, "owner", return_value=("owner", "mock")),
            patch.object(access, "pointer", return_value=Path(tmp) / "new.sheet"),
            patch.object(
                sheets.Sheet, "create", return_value="test_sheet_id"
            ) as create,
        ):
            c = TestClient(m.app)
            for status in (200, 409):
                self.assertEqual(
                    c.post(
                        "/api/v1/setup", headers={"origin": access.ORIGIN}
                    ).status_code,
                    status,
                )
            self.assertEqual(create.call_count, 1)
            self.assertEqual(len(create.call_args.args[1]["Transactions"]), 1)

    def test_google_owner_callback_and_logout(self):
        from unittest.mock import AsyncMock, Mock

        c = TestClient(m.app)
        info = {
            "sub": "test-owner",
            "email": "owner@example.test",
            "email_verified": True,
        }
        token = {
            "userinfo": info,
            "access_token": "synthetic-credential",
            "expires_in": 3600,
            "scope": access.SCOPE,
        }
        provider = Mock()
        provider.google.authorize_access_token = AsyncMock(return_value=token)
        with (
            patch.object(access, "LIVE", True),
            patch.object(access, "oauth", provider),
            patch.dict(os.environ, TRIFOLD_OWNER_EMAIL="owner@example.test"),
            patch.object(access, "sessions", {}),
        ):
            info["email_verified"] = False
            self.assertIn(
                "failed",
                c.get("/auth/callback", follow_redirects=False).headers["location"],
            )
            info["email_verified"] = True
            info["email"] = "wrong@example.test"
            self.assertIn(
                "failed",
                c.get("/auth/callback", follow_redirects=False).headers["location"],
            )
            info["email"] = "owner@example.test"
            r = c.get("/auth/callback", follow_redirects=False)
            self.assertEqual(r.headers["location"], access.ORIGIN)
            self.assertNotIn("synthetic-credential", r.headers["set-cookie"])
            with patch.object(access, "file_id", side_effect=HTTPException(428)):
                self.assertEqual(c.get("/api/v1/dashboard").status_code, 428)
            self.assertEqual(
                c.post("/api/v1/logout", headers={"origin": access.ORIGIN}).status_code,
                200,
            )
            self.assertEqual(c.get("/api/v1/dashboard").status_code, 401)
