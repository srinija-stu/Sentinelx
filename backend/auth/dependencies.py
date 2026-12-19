"""FastAPI authentication and Role-Based Access Control (RBAC) dependencies."""

from typing import Callable, Iterable

from fastapi import Cookie, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from auth.security import decode_session_token
from config import get_settings
from database.connection import get_db
from database.models import User

settings = get_settings()

VALID_ROLES = ("admin", "analyst", "manager", "auditor")


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    session_cookie: str | None = Cookie(default=None, alias=settings.SESSION_COOKIE_NAME),
) -> User:
    """Resolve authenticated user from HTTP-only cookie (or Bearer fallback for API tests)."""
    token = session_cookie
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )

    payload = decode_session_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid. Please sign in again.",
        )

    user = db.query(User).filter(User.id == int(payload["sub"])).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact an administrator.",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Enforce backend role-based access control on endpoints."""
    allowed_set = set(allowed_roles)

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Access denied for role '{current_user.role}'. "
                    f"Required role: {', '.join(sorted(allowed_set))}."
                ),
            )
        return current_user

    return _checker


def require_non_auditor(current_user: User = Depends(get_current_user)) -> User:
    """Explicitly guard write endpoints against read-only auditor access."""
    if current_user.role == "auditor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Auditor role is strictly read-only and cannot perform modifications.",
        )
    return current_user
