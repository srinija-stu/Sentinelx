"""Hindsight Memory inspection, retention, and recall REST endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_roles
from database.connection import get_db
from database.models import Incident, MemoryReference, User
from hindsight.client_wrapper import hindsight_manager
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/memory", tags=["Hindsight Memory"])


class RetainMemoryRequest(BaseModel):
    incident_id: int
    category: str = "incident"
    title: str = Field(..., min_length=4, max_length=255)
    summary: str = Field(..., min_length=10, max_length=3000)
    lesson_learned: str = Field(..., min_length=5, max_length=2000)
    matched_patterns: List[str] = Field(default_factory=list)
    verified_actions: List[str] = Field(default_factory=list)
    verified_outcome: str = "Confirmed Compromise"


class RecallMemoryRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=2000)
    current_patterns: List[str] = Field(default_factory=list)
    exclude_incident_id: Optional[int] = None
    limit: int = Field(default=5, ge=1, le=20)


@router.get("")
def get_memories(
    category: Optional[str] = None,
    direction: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    status_info = hindsight_manager.check_connection()
    query = db.query(MemoryReference)
    if category:
        query = query.filter(MemoryReference.category == category.lower())
    if direction:
        query = query.filter(MemoryReference.direction == direction.lower())
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            (MemoryReference.title.ilike(pattern))
            | (MemoryReference.summary.ilike(pattern))
            | (MemoryReference.lesson_learned.ilike(pattern))
            | (MemoryReference.memory_uid.ilike(pattern))
        )

    memories = query.order_by(MemoryReference.created_at.desc()).all()
    all_retained = db.query(MemoryReference).filter(MemoryReference.direction == "retained").all()
    all_recalled = db.query(MemoryReference).filter(MemoryReference.direction == "recalled").all()

    categories_count = {}
    for m in all_retained:
        categories_count[m.category] = categories_count.get(m.category, 0) + 1

    return {
        "hindsight_status": status_info,
        "summary": {
            "total_retained": len(all_retained),
            "total_recalled": len(all_recalled),
            "categories": categories_count,
        },
        "memories": [
            {
                "id": m.id,
                "memory_uid": m.memory_uid,
                "incident_id": m.incident_id,
                "incident_uid": m.incident.incident_uid if m.incident else None,
                "incident_title": m.incident.title if m.incident else None,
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
    }


@router.post("/retain", status_code=status.HTTP_201_CREATED)
def retain_memory(
    payload: RetainMemoryRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager")),
):
    """Only confirmed incidents can be retained as reusable lessons."""
    inc = db.query(Incident).filter(Incident.id == payload.incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    if inc.status not in ("Resolved", "Confirmed", "False Positive"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only confirmed or resolved incidents may be retained as reusable Hindsight lessons.",
        )

    ref = hindsight_manager.retain_memory(
        db,
        incident_id=inc.id,
        category=payload.category.lower(),
        title=payload.title,
        summary=payload.summary,
        lesson_learned=payload.lesson_learned,
        matched_patterns=payload.matched_patterns,
        verified_actions=payload.verified_actions,
        verified_outcome=payload.verified_outcome,
    )
    inc.hindsight_retained = True

    record_audit_log(
        db,
        action="MEMORY_RETAINED",
        resource_type="memory",
        resource_id=ref.memory_uid,
        actor=current_user,
        details={"incident_uid": inc.incident_uid, "category": ref.category, "source_mode": ref.source_mode},
        request=request,
    )
    db.commit()
    db.refresh(ref)
    return {"message": "Memory retained successfully", "memory_uid": ref.memory_uid, "source_mode": ref.source_mode}


@router.post("/recall")
def recall_memory(
    payload: RecallMemoryRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager")),
):
    result = hindsight_manager.recall_memories(
        db,
        query=payload.query,
        current_patterns=payload.current_patterns,
        exclude_incident_id=payload.exclude_incident_id,
        limit=payload.limit,
    )
    record_audit_log(
        db,
        action="MEMORY_RECALLED",
        resource_type="memory",
        resource_id="query",
        actor=current_user,
        details={"query": payload.query[:120], "matches": len(result["results"]), "mode": result["mode"]},
        request=request,
        commit=True,
    )
    return result
