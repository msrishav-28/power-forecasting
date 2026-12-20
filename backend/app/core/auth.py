import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings

ISSUER = "powergrid-eri-api"


def verify_operator_credentials(username: str, password: str, settings: Settings) -> bool:
    user_ok = hmac.compare_digest(username.encode(), settings.operator_username.encode())
    if settings.operator_password_hash:
        try:
            algorithm, rounds, salt, digest = settings.operator_password_hash.split("$")
            if algorithm != "pbkdf2_sha256" or not salt:
                return False
            actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
            password_ok = hmac.compare_digest(actual, bytes.fromhex(digest))
        except (ValueError, OverflowError):
            return False
    elif settings.operator_password:
        password_ok = hmac.compare_digest(password.encode(), settings.operator_password.encode())
    else:
        return False
    return user_ok and password_ok


def create_access_token(subject: str, settings: Settings) -> tuple[str, str]:
    now = datetime.now(timezone.utc).replace(microsecond=0)
    expires = now + timedelta(hours=settings.auth_token_ttl_hours)
    payload = {"sub": subject, "role": "operator", "iss": ISSUER, "iat": now, "exp": expires}
    return jwt.encode(payload, settings.auth_secret_key, algorithm="HS256"), expires.isoformat()


def require_operator(
    credentials: HTTPAuthorizationCredentials | None = Depends(HTTPBearer(auto_error=False)),
    settings: Settings = Depends(get_settings),
    request: Request = None,
) -> str:
    unauthorized = HTTPException(401, "Invalid or missing token", headers={"WWW-Authenticate": "Bearer"})
    if not credentials or credentials.scheme.lower() != "bearer":
        raise unauthorized
    if settings.environment == "production" and not (settings.operator_password_hash or settings.operator_password):
        raise unauthorized
    try:
        claims = jwt.decode(
            credentials.credentials, settings.auth_secret_key, algorithms=["HS256"], issuer=ISSUER,
            options={"require": ["sub", "role", "iss", "iat", "exp"]},
        )
    except (jwt.InvalidTokenError, TypeError, ValueError, OverflowError):
        raise unauthorized from None
    if claims["role"] != "operator" or claims["sub"] != settings.operator_username:
        raise unauthorized
    if request is not None:
        request.state.operator = claims["sub"]
    return claims["sub"]
