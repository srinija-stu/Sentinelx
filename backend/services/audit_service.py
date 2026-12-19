"""Append-only application audit logging service."""

from typing import Any, Dict, Optional

from fastapi import Request
from sqlalchemy.orm import Session

from database.models import AuditLog, User


def record_audit_log(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    actor: Optional[User] = None,
    actor_email: Optional[str] = None,
    actor_role: Optional[str] = None,
    ip_address: Optional[str] = None,
    request: Optional[Request] = None,
    commit: bool = False,
) -> AuditLog:
    """Create an immutable append-only audit trail entry."""
    resolved_ip = ip_address
    if not resolved_ip and request is not None and request.client is not None:
        resolved_ip = request.client.host

    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else actor_email,
        actor_role=actor.role if actor else actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        details=details or {},
        ip_address=resolved_ip or "127.0.0.1",
    )
    db.add(entry)
    if commit:
        db.commit()
        db.refresh(entry)
    return entry
