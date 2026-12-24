"""Offline Google-mode redirect check with synthetic configuration."""

import os, sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from unittest.mock import AsyncMock
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
os.environ.update(
    TRIFOLD_MODE="google",
    TRIFOLD_OWNER_EMAIL="demo@example.invalid",
    GOOGLE_CLIENT_ID="test",
    GOOGLE_CLIENT_SECRET="test",
)
import main, access

client = TestClient(main.app)
assert client.get("/api/v1/dashboard").status_code == 401
google = access.oauth.google
google.load_server_metadata = AsyncMock(
    return_value=dict(
        authorization_endpoint="https://accounts.google.com/o/oauth2/v2/auth"
    )
)
r = client.get("/auth/login", follow_redirects=False)
args = parse_qs(urlparse(r.headers["location"]).query)
assert (
    args["redirect_uri"] == [access.CALLBACK]
    and args["code_challenge_method"] == ["S256"]
    and "state" in args
    and "nonce" in args
)
print("Google mode blocks anonymous requests and generates state, nonce and PKCE")
