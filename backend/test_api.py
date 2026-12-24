import os

os.environ["TRIFOLD_MODE"] = "demo"
import unittest
from uuid import uuid4
from fastapi.testclient import TestClient
import main


class LedgerTests(unittest.TestCase):
    def setUp(self):
        main.repo = main.DemoRepository()
        self.c = TestClient(main.app)
        self.url = "/api/v1/transactions"
        self.data = dict(
            kind="EXPENSE",
            amount_minor="18500",
            wallet_id=list(main.WALLETS)[0],
            category="Food & Dining",
            effective_date="2026-06-15",
        )

    def bal(self):
        return [
            int(w["balance_minor"])
            for w in self.c.get("/api/v1/dashboard").json()["wallets"]
        ]

    def headers(self, rev=1):
        return {"Idempotency-Key": str(uuid4()), "If-Match": f'"{rev}"'}

    def test_replay(self):
        h = self.headers()
        a = self.c.post(self.url, headers=h, json=self.data)
        self.assertEqual(a.status_code, 201)
        self.assertEqual(
            a.json(), self.c.post(self.url, headers=h, json=self.data).json()
        )
        self.assertEqual(self.bal()[0], 431500)
        self.data["amount_minor"] = "1"
        self.assertEqual(
            self.c.post(self.url, headers=h, json=self.data).status_code, 409
        )

    def test_transfer(self):
        before = self.bal()
        self.data.update(
            kind="TRANSFER", category=None, destination_wallet_id=list(main.WALLETS)[1]
        )
        t = self.c.post(self.url, headers=self.headers(), json=self.data).json()
        self.assertEqual(sum(map(int, t["postings"].values())), 0)
        self.assertEqual(sum(before), sum(self.bal()))
        self.assertEqual(self.bal()[1] - before[1], 18500)
        self.data["destination_wallet_id"] = self.data["wallet_id"]
        self.assertEqual(
            self.c.post(self.url, headers=self.headers(), json=self.data).status_code,
            422,
        )

    def test_edit_void(self):
        uid = self.c.post(self.url, headers=self.headers(), json=self.data).json()["id"]
        url = self.url + "/" + uid
        self.data.update(amount_minor="1", kind="INCOME", category="Salary")
        self.assertEqual(
            self.c.patch(url, headers=self.headers(), json=self.data).status_code, 200
        )
        self.assertEqual(self.bal()[0], 450001)
        self.assertEqual(self.c.delete(url, headers=self.headers()).status_code, 412)
        self.assertEqual(self.c.delete(url, headers=self.headers(2)).status_code, 200)
        self.assertEqual(self.bal()[0], 450000)

    def test_bad_amounts(self):
        for v in [0, "0", "-1", "1.234", "1e5", ""]:
            self.data.update(amount_minor=v)
            self.assertEqual(
                self.c.post(
                    self.url, headers=self.headers(), json=self.data
                ).status_code,
                422,
            )
