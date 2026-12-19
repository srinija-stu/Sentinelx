"""User management REST endpoints (Admin-protected)."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from auth.dependencies import VALID_ROLES, get_current_user, require_roles
from auth.security import hash_password
from database.connection import get_db
from database.models import User
from routes.auth_routes import serialize_user
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/users", tags=["User Management"])


class CreateUserRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)
    role: str
    department: str = "Security Operations"
    is_active: bool = True


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    role: Optional[str] = None
    department: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)


@router.get("")
def list_users(
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role.lower())
    users = query.order_by(User.created_at.desc()).all()
    return {"users": [serialize_user(u) for u in users], "total": len(users)}


@router.get("/roster")
def list_soc_roster(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager", "auditor")),
):
    """Read-only minimal roster for incident assignment & manager workload views."""
    users = db.query(User).filter(User.is_active == True).order_by(User.full_name.asc()).all()
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "department": u.department,
            }
            for u in users
        ]
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    role_norm = payload.role.strip().lower()
    if role_norm not in VALID_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role '{payload.role}'. Must be one of: {', '.join(VALID_ROLES)}.",
        )

    email_norm = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email_norm).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A user with email '{email_norm}' already exists.",
        )

    user = User(
        email=email_norm,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=role_norm,
        department=payload.department.strip(),
        is_active=payload.is_active,
    )
    db.add(user)
    db.flush()

    record_audit_log(
        db,
        action="USER_CREATED",
        resource_type="user",
        resource_id=str(user.id),
        actor=current_user,
        details={"created_email": user.email, "role": user.role, "department": user.department},
        request=request,
    )
    db.commit()
    db.refresh(user)
    return {"message": "User created successfully", "user": serialize_user(user)}


@router.put("/{user_id}")
def update_user(
    user_id: int,
    payload: UpdateUserRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    changes = {}

    if payload.full_name is not None:
        changes["full_name"] = {"from": user.full_name, "to": payload.full_name.strip()}
        user.full_name = payload.full_name.strip()

    if payload.department is not None:
        changes["department"] = {"from": user.department, "to": payload.department.strip()}
        user.department = payload.department.strip()

    if payload.role is not None:
        role_norm = payload.role.strip().lower()
        if role_norm not in VALID_ROLES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid role '{payload.role}'. Must be one of: {', '.join(VALID_ROLES)}.",
            )
        if user.id == current_user.id and role_norm != "admin":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot downgrade their own role.",
            )
        if user.role != role_norm:
            changes["role"] = {"from": user.role, "to": role_norm}
            user.role = role_norm

    if payload.is_active is not None:
        if user.id == current_user.id and not payload.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot deactivate their own active account.",
            )
        if user.is_active != payload.is_active:
            changes["is_active"] = {"from": user.is_active, "to": payload.is_active}
            user.is_active = payload.is_active

    if payload.password:
        user.password_hash = hash_password(payload.password)
        changes["password_reset"] = True

    action_name = "ROLE_CHANGED" if "role" in changes else "USER_UPDATED"
    record_audit_log(
        db,
        action=action_name,
        resource_type="user",
        resource_id=str(user.id),
        actor=current_user,
        details={"target_email": user.email, "changes": changes},
        request=request,
    )
    db.commit()
    db.refresh(user)
    return {"message": "User updated successfully", "user": serialize_user(user)}


@router.delete("/{user_id}")
def deactivate_user(
    user_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account.",
        )

    user.is_active = False
    record_audit_log(
        db,
        action="USER_DEACTIVATED",
        resource_type="user",
        resource_id=str(user.id),
        actor=current_user,
        details={"target_email": user.email, "role": user.role},
        request=request,
    )
    db.commit()
    db.refresh(user)
    return {"message": f"Account {user.email} deactivated.", "user": serialize_user(user)}
