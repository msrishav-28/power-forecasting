from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import create_access_token, require_operator, verify_operator_credentials
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limit
from app.schemas.common import AuthLoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", dependencies=[Depends(rate_limit(10, 60))])
def login(payload: AuthLoginRequest, settings: Settings = Depends(get_settings)) -> TokenResponse:
    if not (settings.operator_password_hash or settings.operator_password):
        raise HTTPException(503, "Operator login is not configured")
    if not verify_operator_credentials(payload.username, payload.password, settings):
        raise HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})
    token, expires = create_access_token(payload.username, settings)
    return TokenResponse(access_token=token, expires_at=expires, username=payload.username)


@router.get("/me")
def me(user: str = Depends(require_operator)) -> dict[str, str]:
    return {"username": user, "role": "operator"}
