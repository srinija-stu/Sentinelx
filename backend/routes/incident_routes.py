"""Incident management, multi-agent investigation, notes, and outcome confirmation routes."""

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from agents.hindsight_agent import hindsight_agent
from agents.orchestrator import orchestrator_agent
from auth.dependencies import get_current_user, require_roles
from database.connection import get_db
from database.models import (
    AgentRun,
    Approval,
    Evidence,
    Incident,
    IncidentEvent,
    IncidentOutcome,
    Investigation,
    MemoryReference,
    ResponseAction,
    SecurityEvent,
    User,
)
from routes.event_routes import serialize_event
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


class CreateIncidentRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=255)
    description: Optional[str] = None
    severity: str = "Medium"
    affected_user: Optional[str] = None
    affected_device: Optional[str] = None
    source_ip: Optional[str] = None
    event_ids: List[int] = Field(default_factory=list)


class UpdateIncidentRequest(BaseModel):
    title: Optional[str] = None
    severity: Optional[str] = None
    status: Optional[str] = None
    assigned_analyst_id: Optional[int] = None
    description: Optional[str] = None


class AddNoteRequest(BaseModel):
    note: str = Field(..., min_length=2, max_length=2000)


class ConfirmOutcomeRequest(BaseModel):
    outcome_label: str = Field(..., min_length=3, max_length=80)
    root_cause: str = Field(..., min_length=5, max_length=2000)
    lessons_learned: str = Field(..., min_length=5, max_length=2000)
    effectiveness_rating: int = Field(default=5, ge=1, le=5)
    retain_to_hindsight: bool = True


def serialize_incident_summary(inc: Incident) -> dict:
    return {
        "id": inc.id,
        "incident_uid": inc.incident_uid,
        "title": inc.title,
        "description": inc.description,
        "severity": inc.severity,
        "status": inc.status,
        "affected_user": inc.affected_user,
        "affected_device": inc.affected_device,
        "source_ip": inc.source_ip,
        "detection_time": inc.detection_time.isoformat() if inc.detection_time else None,
        "assigned_analyst_id": inc.assigned_analyst_id,
        "assigned_analyst_name": inc.assigned_analyst.full_name if inc.assigned_analyst else None,
        "risk_score": inc.risk_score,
        "is_compromise_confirmed": inc.is_compromise_confirmed,
        "hindsight_retained": inc.hindsight_retained,
        "events_count": len(inc.event_links),
        "pending_approvals_count": sum(1 for a in inc.approvals if a.decision == "Pending"),
        "recalled_memories_count": sum(1 for m in inc.memory_references if m.direction == "recalled"),
        "created_at": inc.created_at.isoformat() if inc.created_at else None,
        "updated_at": inc.updated_at.isoformat() if inc.updated_at else None,
        "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else None,
    }


def serialize_incident_detail(db: Session, inc: Incident) -> dict:
    base = serialize_incident_summary(inc)
    events = [link.event for link in inc.event_links if link.event is not None]
    events.sort(
        key=lambda e: e.timestamp.replace(tzinfo=timezone.utc) if e.timestamp.tzinfo is None else e.timestamp
    )

    latest_inv = (
        db.query(Investigation)
        .filter(Investigation.incident_id == inc.id)
        .order_by(Investigation.created_at.desc())
        .first()
    )

    evidence = (
        db.query(Evidence)
        .filter(Evidence.incident_id == inc.id)
        .order_by(Evidence.created_at.asc())
        .all()
    )
    memories = (
        db.query(MemoryReference)
        .filter(MemoryReference.incident_id == inc.id)
        .order_by(MemoryReference.similarity_score.desc())
        .all()
    )
    actions = (
        db.query(ResponseAction)
        .filter(ResponseAction.incident_id == inc.id)
        .order_by(ResponseAction.created_at.asc())
        .all()
    )
    approvals = (
        db.query(Approval)
        .filter(Approval.incident_id == inc.id)
        .order_by(Approval.created_at.desc())
        .all()
    )
    agent_runs = (
        db.query(AgentRun)
        .filter(AgentRun.incident_id == inc.id)
        .order_by(AgentRun.started_at.asc())
        .all()
    )

    base.update({
        "events": [serialize_event(e) for e in events],
        "investigation": {
            "id": latest_inv.id,
            "summary": latest_inv.summary,
            "timeline": latest_inv.timeline_json or [],
            "suspicious_sequences": latest_inv.suspicious_sequences or [],
            "missing_information": latest_inv.missing_information or [],
            "threat_intel": latest_inv.threat_intel_json or {},
            "analyst_notes": latest_inv.analyst_notes or [],
            "ai_model_used": latest_inv.ai_model_used,
            "status": latest_inv.status,
            "updated_at": latest_inv.updated_at.isoformat() if latest_inv.updated_at else None,
        }
        if latest_inv
        else None,
        "evidence": [
            {
                "id": ev.id,
                "evidence_type": ev.evidence_type,
                "title": ev.title,
                "description": ev.description,
                "indicator": ev.indicator,
                "metadata": ev.metadata_json or {},
                "collected_by": ev.collected_by,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
            }
            for ev in evidence
        ],
        "memory_references": [
            {
                "id": m.id,
                "memory_uid": m.memory_uid,
                "category": m.category,
                "direction": m.direction,
                "source_mode": m.source_mode,
                "similarity_score": m.similarity_score,
                "title": m.title,
                "summary": m.summary,
                "lesson_learned": m.lesson_learned,
                "matched_patterns": m.matched_patterns or [],
                "verified_actions": m.verified_actions or [],
                "verified_outcome": m.verified_outcome,
                "hindsight_bank_id": m.hindsight_bank_id,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in memories
        ],
        "response_actions": [
            {
                "id": ra.id,
                "title": ra.title,
                "action_type": ra.action_type,
                "description": ra.description,
                "rationale": ra.rationale,
                "priority": ra.priority,
                "business_impact": ra.business_impact,
                "requires_approval": ra.requires_approval,
                "status": ra.status,
                "recommended_by": ra.recommended_by,
                "memory_influence": ra.memory_influence,
                "created_at": ra.created_at.isoformat() if ra.created_at else None,
            }
            for ra in actions
        ],
        "approvals": [
            {
                "id": ap.id,
                "response_action_id": ap.response_action_id,
                "response_action_title": ap.response_action.title if ap.response_action else None,
                "decision": ap.decision,
                "reason": ap.reason,
                "business_risk_assessment": ap.business_risk_assessment,
                "reviewer_name": ap.reviewer.full_name if ap.reviewer else None,
                "reviewer_email": ap.reviewer.email if ap.reviewer else None,
                "decided_at": ap.decided_at.isoformat() if ap.decided_at else None,
                "created_at": ap.created_at.isoformat() if ap.created_at else None,
            }
            for ap in approvals
        ],
        "agent_runs": [
            {
                "id": ar.id,
                "agent_name": ar.agent_name,
                "stage": ar.stage,
                "status": ar.status,
                "input_summary": ar.input_summary,
                "output_summary": ar.output_summary,
                "execution_ms": ar.execution_ms,
                "error_message": ar.error_message,
                "started_at": ar.started_at.isoformat() if ar.started_at else None,
            }
            for ar in agent_runs
        ],
        "outcome": {
            "outcome_label": inc.outcome.outcome_label,
            "root_cause": inc.outcome.root_cause,
            "lessons_learned": inc.outcome.lessons_learned,
            "effectiveness_rating": inc.outcome.effectiveness_rating,
            "retained_to_memory": inc.outcome.retained_to_memory,
            "confirmed_by": inc.outcome.confirmed_by.full_name if inc.outcome.confirmed_by else None,
            "confirmed_at": inc.outcome.confirmed_at.isoformat() if inc.outcome.confirmed_at else None,
        }
        if inc.outcome
        else None,
    })
    return base


@router.get("")
def list_incidents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Incident)
    if status_filter:
        query = query.filter(Incident.status == status_filter)
    if severity:
        query = query.filter(Incident.severity == severity)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            (Incident.title.ilike(pattern))
            | (Incident.incident_uid.ilike(pattern))
            | (Incident.affected_user.ilike(pattern))
            | (Incident.source_ip.ilike(pattern))
        )

    incidents = query.order_by(Incident.detection_time.desc()).all()
    return {
        "incidents": [serialize_incident_summary(i) for i in incidents],
        "total": len(incidents),
    }


@router.get("/{incident_id}")
def get_incident(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    return {"incident": serialize_incident_detail(db, inc)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: CreateIncidentRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst")),
):
    count = db.query(Incident).count() + 1
    inc = Incident(
        incident_uid=f"INC-2026-{count:04d}",
        title=payload.title,
        description=payload.description,
        severity=payload.severity,
        status="Open",
        affected_user=payload.affected_user,
        affected_device=payload.affected_device,
        source_ip=payload.source_ip,
        assigned_analyst_id=current_user.id if current_user.role == "analyst" else None,
        risk_score=60.0 if payload.severity in ("High", "Critical") else 35.0,
    )
    db.add(inc)
    db.flush()

    for ev_id in payload.event_ids:
        ev = db.query(SecurityEvent).filter(SecurityEvent.id == ev_id).first()
        if ev:
            db.add(IncidentEvent(incident_id=inc.id, event_id=ev.id, correlation_reason="Manual analyst link"))

    record_audit_log(
        db,
        action="INCIDENT_CREATED",
        resource_type="incident",
        resource_id=inc.incident_uid,
        actor=current_user,
        details={"title": inc.title, "severity": inc.severity},
        request=request,
    )
    db.commit()
    db.refresh(inc)
    return {"message": "Incident created", "incident": serialize_incident_summary(inc)}


@router.put("/{incident_id}")
def update_incident(
    incident_id: int,
    payload: UpdateIncidentRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager")),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    changes = {}
    if payload.title is not None:
        inc.title = payload.title
        changes["title"] = payload.title
    if payload.severity is not None:
        inc.severity = payload.severity
        changes["severity"] = payload.severity
    if payload.status is not None:
        inc.status = payload.status
        changes["status"] = payload.status
        if payload.status == "Resolved":
            inc.resolved_at = datetime.now(timezone.utc)
    if payload.assigned_analyst_id is not None:
        inc.assigned_analyst_id = payload.assigned_analyst_id
        changes["assigned_analyst_id"] = payload.assigned_analyst_id
    if payload.description is not None:
        inc.description = payload.description
        changes["description_updated"] = True

    record_audit_log(
        db,
        action="INCIDENT_UPDATED",
        resource_type="incident",
        resource_id=inc.incident_uid,
        actor=current_user,
        details=changes,
        request=request,
    )
    db.commit()
    db.refresh(inc)
    return {"message": "Incident updated", "incident": serialize_incident_summary(inc)}


@router.post("/{incident_id}/investigate")
def run_investigation(
    incident_id: int,
    request: Request,
    force: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager")),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    result = orchestrator_agent.run_investigation_pipeline(db, inc, actor=current_user, force=force)
    db.commit()
    db.refresh(inc)
    return {
        "message": "Multi-agent investigation pipeline completed.",
        "orchestration": result,
        "incident": serialize_incident_detail(db, inc),
    }


@router.get("/{incident_id}/investigation")
def get_investigation(
    incident_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    detail = serialize_incident_detail(db, inc)
    return {
        "incident_uid": inc.incident_uid,
        "investigation": detail["investigation"],
        "agent_runs": detail["agent_runs"],
        "memory_references": detail["memory_references"],
        "response_actions": detail["response_actions"],
    }


@router.post("/{incident_id}/notes")
def add_investigation_note(
    incident_id: int,
    payload: AddNoteRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager")),
):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    inv = (
        db.query(Investigation)
        .filter(Investigation.incident_id == inc.id)
        .order_by(Investigation.created_at.desc())
        .first()
    )
    if not inv:
        inv = Investigation(
            incident_id=inc.id,
            investigator_id=current_user.id,
            summary="Manual analyst investigation initiated; automated pipeline pending.",
            analyst_notes=[],
            status="In Progress",
        )
        db.add(inv)
        db.flush()

    notes = list(inv.analyst_notes or [])
    notes.append(
        {
            "author": current_user.full_name,
            "email": current_user.email,
            "role": current_user.role,
            "note": payload.note.strip(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    inv.analyst_notes = notes

    record_audit_log(
        db,
        action="INVESTIGATION_NOTE_ADDED",
        resource_type="incident",
        resource_id=inc.incident_uid,
        actor=current_user,
        details={"note_preview": payload.note[:120]},
        request=request,
    )
    db.commit()
    return {"message": "Investigation note recorded", "notes": notes}


@router.post("/{incident_id}/outcome")
def confirm_incident_outcome(
    incident_id: int,
    payload: ConfirmOutcomeRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    """Manager/Admin confirms final incident outcome and retains lessons to Hindsight memory."""
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    is_compromise = payload.outcome_label.lower() in ("confirmed compromise", "contained threat")
    inc.is_compromise_confirmed = is_compromise
    inc.status = "False Positive" if payload.outcome_label.lower() == "false positive" else "Resolved"
    inc.resolved_at = datetime.now(timezone.utc)

    for link in inc.event_links:
        if link.event:
            link.event.status = "False Positive" if inc.status == "False Positive" else "Resolved"

    existing_outcome = db.query(IncidentOutcome).filter(IncidentOutcome.incident_id == inc.id).first()
    if existing_outcome:
        existing_outcome.outcome_label = payload.outcome_label
        existing_outcome.root_cause = payload.root_cause
        existing_outcome.lessons_learned = payload.lessons_learned
        existing_outcome.effectiveness_rating = payload.effectiveness_rating
        existing_outcome.confirmed_by_id = current_user.id
        existing_outcome.confirmed_at = datetime.now(timezone.utc)
        outcome = existing_outcome
    else:
        outcome = IncidentOutcome(
            incident_id=inc.id,
            confirmed_by_id=current_user.id,
            outcome_label=payload.outcome_label,
            root_cause=payload.root_cause,
            lessons_learned=payload.lessons_learned,
            effectiveness_rating=payload.effectiveness_rating,
            retained_to_memory=False,
        )
        db.add(outcome)
        db.flush()

    retained_refs = []
    if payload.retain_to_hindsight:
        events = [link.event for link in inc.event_links if link.event is not None]
        approved_titles = [
            ap.response_action.title
            for ap in inc.approvals
            if ap.decision == "Approved" and ap.response_action
        ]
        retained_refs = hindsight_agent.retain_confirmed_outcome(
            db,
            incident=inc,
            events=events,
            outcome=outcome,
            approved_actions=approved_titles,
        )

    record_audit_log(
        db,
        action="INCIDENT_OUTCOME_CONFIRMED",
        resource_type="incident",
        resource_id=inc.incident_uid,
        actor=current_user,
        details={
            "outcome_label": payload.outcome_label,
            "retained_to_hindsight": bool(retained_refs),
            "memories_created": len(retained_refs),
        },
        request=request,
    )
    db.commit()
    db.refresh(inc)
    return {
        "message": "Incident outcome confirmed" + (" and retained in Hindsight memory." if retained_refs else "."),
        "incident": serialize_incident_detail(db, inc),
    }
