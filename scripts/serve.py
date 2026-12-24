"""Supervise both localhost services and stop them together."""

import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

root = Path(__file__).resolve().parents[1]
for port in (3000, 8000):
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            sys.exit(f"Port {port} unavailable. Stop the other server, then retry.")
children = []


def stop(*args):
    raise KeyboardInterrupt


signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGHUP, stop)
try:
    for folder, command in [
        (
            "backend",
            [
                sys.executable,
                "-m",
                "uvicorn",
                "main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000",
                "--no-access-log",
                "--reload",
            ],
        ),
        (
            "frontend",
            [
                "node",
                "node_modules/next/dist/bin/next",
                "dev",
                "--webpack",
                "--hostname",
                "127.0.0.1",
                "--port",
                "3000",
            ],
        ),
    ]:
        children.append(
            subprocess.Popen(command, cwd=root / folder, start_new_session=True)
        )
    url = "http://127.0.0.1:3000"
    http = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    ready = False
    deadline = time.monotonic() + 100
    while True:
        if any(child.poll() is not None for child in children):
            sys.exit("A Trifold server stopped. Check the messages above.")
        if not ready:
            if time.monotonic() > deadline:
                sys.exit("The dashboard did not respond in time.")
            try:
                with http.open(url + "/api/v1/health", timeout=4) as resp:
                    ready = b"mode" in resp.read()
            except OSError:
                pass
            if ready:
                print(
                    "Trifold ready at", url, "— Ctrl+C stops both servers.", flush=True
                )
                if sys.platform == "darwin":
                    webbrowser.open(url)
        time.sleep(0.5)
except KeyboardInterrupt:
    pass
finally:
    for child in children:
        try:
            os.killpg(child.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    for child in children:
        try:
            child.wait(timeout=6)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            child.wait()
