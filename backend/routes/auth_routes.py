"""Authentication REST endpoints with HTTP-only session cookies."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user
from auth.security import create_session_token, verify_password
from config import get_settings
from database.connection import get_db
from database.models import User
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
settings = get_settings()

ROLE_REDIRECTS = {
    "admin": "/admin/dashboard",
    "analyst": "/analyst/dashboard",
    "manager": "/manager/dashboard",
    "auditor": "/auditor/dashboard",
}


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "department": user.department,
        "is_active": user.is_active,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "redirect_path": ROLE_REDIRECTS.get(user.role, "/login"),
    }


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    email_norm = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()

    if not user or not verify_password(payload.password, user.password_hash):
        record_audit_log(
            db,
            action="LOGIN_FAILED",
            resource_type="auth",
            resource_id=email_norm,
            actor_email=email_norm,
            actor_role=user.role if user else "unknown",
            details={"reason": "Invalid email or password"},
            request=request,
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        record_audit_log(
            db,
            action="LOGIN_BLOCKED_INACTIVE",
            resource_type="auth",
            resource_id=str(user.id),
            actor=user,
            details={"reason": "Deactivated account login attempt"},
            request=request,
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been deactivated. Contact an administrator.",
        )

    user.last_login_at = datetime.now(timezone.utc)
    token = create_session_token(
        user_id=user.id,
        email=user.email,
        role=user.role,
        remember_me=payload.remember_me,
    )

    max_age = (
        settings.REMEMBER_ME_EXPIRE_DAYS * 86400
        if payload.remember_me
        else settings.SESSION_EXPIRE_HOURS * 3600
    )

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        max_age=max_age,
        samesite=settings.COOKIE_SAMESITE,
        secure=settings.COOKIE_SECURE,
        path="/",
    )

    record_audit_log(
        db,
        action="LOGIN_SUCCESS",
        resource_type="auth",
        resource_id=str(user.id),
        actor=user,
        details={"remember_me": payload.remember_me},
        request=request,
        commit=True,
    )

    return {
        "message": "Authentication successful",
        "user": serialize_user(user),
        "redirect_path": ROLE_REDIRECTS.get(user.role, "/login"),
    }


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record_audit_log(
        db,
        action="LOGOUT",
        resource_type="auth",
        resource_id=str(current_user.id),
        actor=current_user,
        details={"email": current_user.email},
        request=request,
        commit=True,
    )
    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    return {"message": "Signed out successfully"}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "user": serialize_user(current_user),
        "redirect_path": ROLE_REDIRECTS.get(current_user.role, "/login"),
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    """Explicit placeholder endpoint for password recovery in MVP."""
    return {
        "supported": False,
        "message": (
            f"Self-service password recovery for {payload.email} is not enabled in this MVP deployment. "
            "Please contact your SentinelX Administrator (admin@sentinelx.demo) to reset credentials via User Management."
        ),
    }
