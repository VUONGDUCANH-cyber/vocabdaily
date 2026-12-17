import hashlib
import hmac
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Callable, Optional

from backend.db import Database

SESSION_COOKIE_NAME = "vd_session"
GUEST_COOKIE_NAME = "vd_guest"
PBKDF2_ITERATIONS = 200_000


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.status_code = status_code


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash or not isinstance(stored_hash, str):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
        return False
    try:
        iterations = int(parts[1])
        salt = bytes.fromhex(parts[2])
        expected = bytes.fromhex(parts[3])
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(dk, expected)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def issue_session(db: Database, user_id: int, ttl_seconds: int = 2_592_000) -> str:
    raw_token = secrets.token_urlsafe(32)
    expires_at = int(time.time()) + int(ttl_seconds)
    db.create_session(user_id, hash_token(raw_token), expires_at=expires_at)
    return raw_token


def parse_cookies(cookie_header: Optional[str]) -> dict[str, str]:
    if not cookie_header:
        return {}
    out: dict[str, str] = {}
    for chunk in cookie_header.split(";"):
        part = chunk.strip()
        if not part or "=" not in part:
            continue
        k, v = part.split("=", 1)
        out[k.strip()] = v.strip()
    return out


def format_cookie(name: str, value: str, max_age: int, secure: bool = False) -> str:
    attrs = [
        f"{name}={value}",
        "Path=/",
        f"Max-Age={int(max_age)}",
        "HttpOnly",
        "SameSite=Lax",
    ]
    if secure:
        attrs.append("Secure")
    return "; ".join(attrs)


def sign_guest_token(guest_id: str, secret_salt: str) -> str:
    sig = hmac.new(secret_salt.encode("utf-8"), guest_id.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    return f"{guest_id}.{sig}"


def verify_guest_token(token: Optional[str], secret_salt: str) -> Optional[str]:
    if not token or "." not in token:
        return None
    guest_id, sig = token.rsplit(".", 1)
    if not guest_id or len(guest_id) > 64:
        return None
    expected = hmac.new(secret_salt.encode("utf-8"), guest_id.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    if hmac.compare_digest(sig, expected):
        return guest_id
    return None


def _default_google_token_fetcher(id_token: str) -> dict:
    qs = urllib.parse.urlencode({"id_token": id_token})
    url = f"https://oauth2.googleapis.com/tokeninfo?{qs}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except (urllib.error.URLError, urllib.error.HTTPError, ValueError) as exc:
        raise AuthError("Không thể xác thực tài khoản Google.", status_code=401) from exc


def verify_google_id_token(
    id_token: str,
    expected_client_id: str,
    fetcher: Optional[Callable[[str], dict]] = None,
) -> dict:
    clean_client_id = (expected_client_id or "").strip()
    if not clean_client_id:
        raise AuthError("Máy chủ chưa cấu hình Google Sign-In.", status_code=503)
    if not id_token or not isinstance(id_token, str):
        raise AuthError("Thiếu mã xác thực Google.", status_code=400)

    fetch_fn = fetcher or _default_google_token_fetcher
    payload = fetch_fn(id_token)
    if not isinstance(payload, dict):
        raise AuthError("Phản hồi xác thực Google không hợp lệ.", status_code=401)

    iss = str(payload.get("iss") or "")
    aud = str(payload.get("aud") or "")
    sub = str(payload.get("sub") or "").strip()
    email = str(payload.get("email") or "").strip().lower()
    email_verified = str(payload.get("email_verified") or "").lower() in ("true", "1")

    if iss not in ("accounts.google.com", "https://accounts.google.com"):
        raise AuthError("Nguồn phát hành token Google không hợp lệ.", status_code=401)
    if aud != clean_client_id:
        raise AuthError("Google Client ID không khớp.", status_code=401)
    if not email_verified or not sub or not email:
        raise AuthError("Email Google chưa được xác minh.", status_code=401)

    exp = payload.get("exp")
    if exp is not None:
        try:
            if int(exp) < int(time.time()):
                raise AuthError("Phiên đăng nhập Google đã hết hạn.", status_code=401)
        except ValueError as exc:
            raise AuthError("Thời hạn token Google không hợp lệ.", status_code=401) from exc

    name = str(payload.get("name") or email.split("@")[0]).strip()[:80]
    return {"sub": sub, "email": email, "name": name}
