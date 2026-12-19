"""Manager Approval Centre REST endpoints."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_roles
from database.connection import get_db
from database.models import Approval, Incident, Investigation, MemoryReference, User
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/approvals", tags=["Manager Approvals"])

VALID_DECISIONS = ("Approved", "Rejected", "More Investigation Requested")


class ApprovalDecisionRequest(BaseModel):
    decision: str
    reason: str = Field(..., min_length=3, max_length=2000)
    business_risk_assessment: Optional[str] = Field(default=None, max_length=1000)


def serialize_approval(db: Session, ap: Approval) -> dict:
    inc = ap.incident
    ra = ap.response_action
    latest_inv = None
    recalled_count = 0
    if inc:
        latest_inv = (
            db.query(Investigation)
            .filter(Investigation.incident_id == inc.id)
            .order_by(Investigation.created_at.desc())
            .first()
        )
        recalled_count = (
            db.query(MemoryReference)
            .filter(MemoryReference.incident_id == inc.id, MemoryReference.direction == "recalled")
            .count()
        )

    return {
        "id": ap.id,
        "incident_id": ap.incident_id,
        "incident_uid": inc.incident_uid if inc else None,
        "incident_title": inc.title if inc else None,
        "incident_severity": inc.severity if inc else None,
        "incident_status": inc.status if inc else None,
        "affected_user": inc.affected_user if inc else None,
        "affected_device": inc.affected_device if inc else None,
        "source_ip": inc.source_ip if inc else None,
        "risk_score": inc.risk_score if inc else None,
        "ai_reasoning_summary": latest_inv.summary if latest_inv else None,
        "recalled_memories_count": recalled_count,
        "response_action_id": ap.response_action_id,
        "action_title": ra.title if ra else None,
        "action_type": ra.action_type if ra else None,
        "action_description": ra.description if ra else None,
        "action_rationale": ra.rationale if ra else None,
        "action_priority": ra.priority if ra else None,
        "business_impact": ra.business_impact if ra else None,
        "memory_influence": ra.memory_influence if ra else None,
        "action_status": ra.status if ra else None,
        "decision": ap.decision,
        "reason": ap.reason,
        "business_risk_assessment": ap.business_risk_assessment,
        "requested_by": ap.requested_by.full_name if ap.requested_by else "Orchestrator Pipeline",
        "reviewer_name": ap.reviewer.full_name if ap.reviewer else None,
        "reviewer_email": ap.reviewer.email if ap.reviewer else None,
        "decided_at": ap.decided_at.isoformat() if ap.decided_at else None,
        "created_at": ap.created_at.isoformat() if ap.created_at else None,
    }


@router.get("")
def list_approvals(
    decision: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Approval)
    if decision:
        query = query.filter(Approval.decision == decision)
    approvals = query.order_by(Approval.created_at.desc()).all()
    return {
        "approvals": [serialize_approval(db, ap) for ap in approvals],
        "counts": {
            "pending": db.query(Approval).filter(Approval.decision == "Pending").count(),
            "approved": db.query(Approval).filter(Approval.decision == "Approved").count(),
            "rejected": db.query(Approval).filter(Approval.decision == "Rejected").count(),
            "more_investigation": db.query(Approval).filter(Approval.decision == "More Investigation Requested").count(),
        },
    }


@router.post("/{approval_id}/decision")
def decide_approval(
    approval_id: int,
    payload: ApprovalDecisionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("manager", "admin")),
):
    if payload.decision not in VALID_DECISIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid decision. Must be one of: {', '.join(VALID_DECISIONS)}.",
        )

    ap = db.query(Approval).filter(Approval.id == approval_id).first()
    if not ap:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval record not found.")

    ap.decision = payload.decision
    ap.reason = payload.reason.strip()
    ap.business_risk_assessment = (payload.business_risk_assessment or "").strip() or None
    ap.reviewer_id = current_user.id
    ap.decided_at = datetime.now(timezone.utc)

    ra = ap.response_action
    if ra:
        if payload.decision == "Approved":
            ra.status = "Approved (Simulated Execution)"
        elif payload.decision == "Rejected":
            ra.status = "Rejected"
        else:
            ra.status = "More Investigation Requested"

    inc = ap.incident
    if inc:
        if payload.decision == "More Investigation Requested":
            inc.status = "Under Investigation"
        else:
            remaining_pending = (
                db.query(Approval)
                .filter(Approval.incident_id == inc.id, Approval.decision == "Pending", Approval.id != ap.id)
                .count()
            )
            if remaining_pending == 0 and payload.decision == "Approved":
                inc.status = "Confirmed"
                inc.is_compromise_confirmed = True

    record_audit_log(
        db,
        action="APPROVAL_DECISION",
        resource_type="approval",
        resource_id=str(ap.id),
        actor=current_user,
        details={
            "incident_uid": inc.incident_uid if inc else None,
            "response_action": ra.title if ra else None,
            "decision": payload.decision,
            "reason": ap.reason,
            "note": "MVP state update only; no external IAM/infrastructure action executed.",
        },
        request=request,
    )
    db.commit()
    db.refresh(ap)

    return {
        "message": f"Approval decision '{payload.decision}' recorded (MVP state updated).",
        "approval": serialize_approval(db, ap),
    }
