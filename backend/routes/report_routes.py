"""Incident, Audit, and Compliance Reporting endpoints with CSV export."""

import csv
import io
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user
from database.connection import get_db
from database.models import Approval, AuditLog, Incident, MemoryReference, User

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/incidents")
def incident_report(
    format: Optional[str] = Query(default="json"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    incidents = db.query(Incident).order_by(Incident.detection_time.desc()).all()
    rows = []
    for inc in incidents:
        rows.append({
            "incident_uid": inc.incident_uid,
            "title": inc.title,
            "severity": inc.severity,
            "status": inc.status,
            "affected_user": inc.affected_user or "",
            "affected_device": inc.affected_device or "",
            "source_ip": inc.source_ip or "",
            "risk_score": inc.risk_score,
            "assigned_analyst": inc.assigned_analyst.full_name if inc.assigned_analyst else "Unassigned",
            "events_count": len(inc.event_links),
            "hindsight_retained": inc.hindsight_retained,
            "outcome_label": inc.outcome.outcome_label if inc.outcome else "Pending Confirmation",
            "detection_time": inc.detection_time.isoformat() if inc.detection_time else "",
            "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else "",
        })

    if format and format.lower() == "csv":
        output = io.StringIO()
        fieldnames = list(rows[0].keys()) if rows else [
            "incident_uid", "title", "severity", "status", "affected_user",
            "affected_device", "source_ip", "risk_score", "assigned_analyst",
            "events_count", "hindsight_retained", "outcome_label", "detection_time", "resolved_at",
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
        output.seek(0)
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=sentinelx-incident-report.csv"},
        )

    return {"report_type": "incidents", "total": len(rows), "records": rows}


@router.get("/audit")
def audit_report(
    format: Optional[str] = Query(default="json"),
    limit: int = Query(default=250, ge=1, le=2000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    rows = [
        {
            "id": log.id,
            "timestamp": log.created_at.isoformat() if log.created_at else "",
            "actor_email": log.actor_email or "",
            "actor_role": log.actor_role or "",
            "action": log.action,
            "resource_type": log.resource_type,
            "resource_id": log.resource_id or "",
            "ip_address": log.ip_address or "",
            "details": str(log.details or {}),
        }
        for log in logs
    ]

    if format and format.lower() == "csv":
        output = io.StringIO()
        fieldnames = [
            "id", "timestamp", "actor_email", "actor_role",
            "action", "resource_type", "resource_id", "ip_address", "details",
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
        output.seek(0)
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=sentinelx-audit-trail.csv"},
        )

    return {"report_type": "audit", "total": len(rows), "records": rows}


@router.get("/compliance")
def compliance_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total_incidents = db.query(Incident).count()
    resolved_incidents = db.query(Incident).filter(Incident.status.in_(["Resolved", "False Positive"])).count()
    retained_memories = db.query(MemoryReference).filter(MemoryReference.direction == "retained").count()
    total_approvals = db.query(Approval).count()
    decided_approvals = db.query(Approval).filter(Approval.decision != "Pending").count()
    audit_events = db.query(AuditLog).count()

    return {
        "controls": [
            {
                "control_id": "SOC-CTRL-01",
                "name": "Human-in-the-Loop Containment Approval",
                "status": "Compliant",
                "metric": f"{decided_approvals}/{total_approvals} approval requests reviewed",
                "description": "All destructive containment actions require explicit Security Manager approval.",
            },
            {
                "control_id": "SOC-CTRL-02",
                "name": "Immutable Append-Only Audit Logging",
                "status": "Compliant",
                "metric": f"{audit_events} immutable audit records",
                "description": "Authentication, role changes, approvals, and agent runs are logged append-only.",
            },
            {
                "control_id": "SOC-CTRL-03",
                "name": "Verified Memory Retention Hygiene",
                "status": "Compliant",
                "metric": f"{retained_memories} verified lesson entries",
                "description": "Only confirmed outcomes are retained; credentials/secrets are excluded.",
            },
            {
                "control_id": "SOC-CTRL-04",
                "name": "Incident Resolution & Triage Coverage",
                "status": "Active Monitoring",
                "metric": f"{resolved_incidents}/{total_incidents} incidents closed",
                "description": "Tracks timely investigation and outcome verification across open incidents.",
            },
        ]
    }
