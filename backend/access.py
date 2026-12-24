"""Local web OAuth. The signed cookie holds a random ID, never Google tokens."""

from pathlib import Path
from secrets import token_urlsafe
from time import monotonic
import os
import re
from authlib.integrations.starlette_client import OAuth
from dotenv import load_dotenv
from fastapi import HTTPException, Request
from fastapi.responses import RedirectResponse, JSONResponse
from starlette.middleware.sessions import SessionMiddleware
from sheets import stable

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / "backend/.env")
MODE = os.getenv("TRIFOLD_MODE", "demo")
if MODE not in ("demo", "google"):
    raise RuntimeError("Invalid TRIFOLD_MODE")
LIVE = MODE == "google"
ORIGIN = "http://127.0.0.1:3000"
CALLBACK = "http://127.0.0.1:8000/auth/callback"
SCOPE = "https://www.googleapis.com/auth/drive.file"
sessions = {}
oauth = OAuth()
if LIVE:
    oauth.register(
        "google",
        client_id=os.environ["GOOGLE_CLIENT_ID"],
        client_secret=os.environ["GOOGLE_CLIENT_SECRET"],
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={
            "scope": "openid email " + SCOPE,
            "code_challenge_method": "S256",
        },
    )
    if not os.environ.get("TRIFOLD_OWNER_EMAIL", "").strip():
        raise RuntimeError("Configure TRIFOLD_OWNER_EMAIL")


def owner(request):
    row = sessions.get(request.session.get("sid"))
    if not row or monotonic() >= row[2]:
        raise HTTPException(401, "SIGN_IN_AGAIN")
    return row[:2]


def pointer(uid):
    return Path.home() / ".config" / "trifold" / (uid + ".sheet")


def file_id(uid):
    p = pointer(uid)
    if not p.exists():
        raise HTTPException(428, "CREATE_SHEET")
    s = p.read_text().strip()
    if not re.fullmatch("[A-Za-z0-9_-]{10,200}", s):
        raise HTTPException(503, "CHECK_SHEET_POINTER")
    return s


def install(app):
    app.add_middleware(
        SessionMiddleware,
        secret_key=token_urlsafe(48),
        session_cookie="trifold_session",
        same_site="lax",
        max_age=3600,
    )

    @app.middleware("http")
    async def gate(request: Request, call_next):
        if (
            request.method not in ("GET", "HEAD")
            and LIVE
            and request.headers.get("origin") != ORIGIN
        ):
            return JSONResponse({"detail": "INVALID_ORIGIN"}, 403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.get("/auth/login")
    async def login(request: Request):
        if not LIVE:
            raise HTTPException(404)
        return await oauth.google.authorize_redirect(
            request, CALLBACK, prompt="select_account"
        )

    @app.get("/auth/callback")
    async def callback(request: Request):
        if not LIVE:
            raise HTTPException(404)
        try:
            token = await oauth.google.authorize_access_token(request)
            info = token["userinfo"]
            if (
                info.get("email_verified") is not True
                or not info.get("sub")
                or info.get("email", "").casefold()
                != os.environ["TRIFOLD_OWNER_EMAIL"].strip().casefold()
                or SCOPE not in token.get("scope", "").split()
            ):
                raise ValueError()
            uid = stable(info["sub"])
            sid = token_urlsafe(32)
            sessions.clear()
            sessions[sid] = (
                uid,
                token["access_token"],
                monotonic() + min(3500, int(token["expires_in"]) - 60),
            )
            request.session.clear()
            request.session["sid"] = sid
        except Exception:
            request.session.clear()
            return RedirectResponse(ORIGIN + "/?auth=failed")
        return RedirectResponse(ORIGIN)

    @app.post("/api/v1/logout")
    def logout(request: Request):
        sessions.pop(request.session.get("sid"), None)
        request.session.clear()
        return {"ok": True}

    @app.get("/api/v1/health")
    def health():
        return {"mode": MODE}
