"""Run after npm run build. Starts temporary loopback servers on 3000 and 8000."""

import socket, os, subprocess, sys, time, httpx, uuid
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.environ["TRIFOLD_MODE"] = "demo"
for port in (3000, 8000):
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("127.0.0.1", port))
servers = []
try:
    servers.append(
        subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1"],
            cwd=root / "backend",
        )
    )
    servers.append(
        subprocess.Popen(
            ["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1"],
            cwd=root / "frontend",
        )
    )
    with httpx.Client(base_url="http://127.0.0.1:3000/api/v1/", trust_env=False) as c:
        for _ in range(50):
            if any(s.poll() is not None for s in servers):
                raise RuntimeError("Failed to start local servers")
            try:
                if (
                    c.get("http://127.0.0.1:8000/api/v1/health").json()["mode"]
                    != "demo"
                ):
                    raise RuntimeError("Smoke tests require demo mode")
                r = c.get("dashboard")
                if r.status_code == 200:
                    break
            except httpx.ConnectError:
                pass
            time.sleep(0.2)
        else:
            raise RuntimeError("Dashboard unavailable")
        wallet = r.json()["wallets"][0]
        assert wallet["balance_minor"] == "450000"
        post = c.post(
            "transactions",
            headers={"Idempotency-Key": str(uuid.uuid4())},
            json=dict(
                kind="EXPENSE",
                wallet_id=wallet["id"],
                amount_minor="18500",
                category="Food & Dining",
                effective_date="2026-06-15",
            ),
        )
        assert post.status_code == 201, post.text
        assert c.get("dashboard").json()["wallets"][0]["balance_minor"] == "431500"
        print("Next.js → FastAPI save and balance checks passed")
finally:
    for s in servers:
        s.terminate()
        s.wait(timeout=10)
