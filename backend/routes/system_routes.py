"""System overview metrics, AI agent telemetry, settings, audit logs, and threat intel."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth.dependencies import get_current_user, require_roles
from data.threat_intel_db import MITRE_ATTACK_MAPPING, SIMULATED_DOMAIN_REPUTATION, SIMULATED_IP_REPUTATION
from database.connection import get_db
from database.models import (
    AgentRun,
    Approval,
    AuditLog,
    Incident,
    MemoryReference,
    SecurityEvent,
    SystemSetting,
    User,
)
from hindsight.client_wrapper import hindsight_manager
from services.audit_service import record_audit_log
from services.gemini_service import gemini_service

router = APIRouter(prefix="/api/system", tags=["System & Telemetry"])


class UpdateSettingRequest(BaseModel):
    key: str
    value: Any


@router.get("/overview")
def get_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    users = db.query(User).all()
    events = db.query(SecurityEvent).all()
    incidents = db.query(Incident).all()
    approvals = db.query(Approval).all()
    agent_runs = db.query(AgentRun).order_by(AgentRun.started_at.desc()).limit(25).all()
    memory_refs = db.query(MemoryReference).order_by(MemoryReference.created_at.desc()).limit(20).all()
    audit_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(15).all()

    severity_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for inc in incidents:
        severity_counts[inc.severity] = severity_counts.get(inc.severity, 0) + 1

    event_status_counts = {}
    for ev in events:
        event_status_counts[ev.status] = event_status_counts.get(ev.status, 0) + 1

    # Analyst workload
    analysts = [u for u in users if u.role == "analyst" and u.is_active]
    analyst_workload = []
    for a in analysts:
        assigned = [i for i in incidents if i.assigned_analyst_id == a.id]
        analyst_workload.append({
            "analyst_id": a.id,
            "name": a.full_name,
            "email": a.email,
            "open_count": sum(1 for i in assigned if i.status not in ("Resolved", "False Positive")),
            "resolved_count": sum(1 for i in assigned if i.status in ("Resolved", "False Positive")),
            "total_assigned": len(assigned),
        })

    hindsight_status = hindsight_manager.check_connection()

    return {
        "kpis": {
            "total_users": len(users),
            "active_users": sum(1 for u in users if u.is_active),
            "total_events": len(events),
            "suspicious_events": sum(1 for e in events if e.status != "Normal"),
            "total_incidents": len(incidents),
            "active_incidents": sum(1 for i in incidents if i.status not in ("Resolved", "False Positive")),
            "resolved_incidents": sum(1 for i in incidents if i.status in ("Resolved", "False Positive")),
            "critical_incidents": severity_counts.get("Critical", 0),
            "high_risk_incidents": severity_counts.get("Critical", 0) + severity_counts.get("High", 0),
            "open_investigations": sum(1 for i in incidents if i.status in ("Open", "Under Investigation")),
            "pending_approvals": sum(1 for a in approvals if a.decision == "Pending"),
            "approved_actions": sum(1 for a in approvals if a.decision == "Approved"),
            "rejected_actions": sum(1 for a in approvals if a.decision == "Rejected"),
            "active_ai_agents": 6,
            "retained_memories": db.query(MemoryReference).filter(MemoryReference.direction == "retained").count(),
            "recalled_memories": db.query(MemoryReference).filter(MemoryReference.direction == "recalled").count(),
        },
        "severity_distribution": [
            {"name": k, "value": v} for k, v in severity_counts.items()
        ],
        "event_status_distribution": [
            {"name": k, "value": v} for k, v in event_status_counts.items()
        ],
        "analyst_workload": analyst_workload,
        "recent_agent_runs": [
            {
                "id": ar.id,
                "incident_id": ar.incident_id,
                "agent_name": ar.agent_name,
                "stage": ar.stage,
                "status": ar.status,
                "output_summary": ar.output_summary,
                "execution_ms": ar.execution_ms,
                "started_at": ar.started_at.isoformat() if ar.started_at else None,
            }
            for ar in agent_runs[:10]
        ],
        "recent_memory_activity": [
            {
                "id": m.id,
                "memory_uid": m.memory_uid,
                "incident_id": m.incident_id,
                "direction": m.direction,
                "category": m.category,
                "source_mode": m.source_mode,
                "similarity_score": m.similarity_score,
                "title": m.title,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in memory_refs[:8]
        ],
        "recent_system_activity": [
            {
                "id": al.id,
                "action": al.action,
                "actor_email": al.actor_email,
                "actor_role": al.actor_role,
                "resource_type": al.resource_type,
                "resource_id": al.resource_id,
                "created_at": al.created_at.isoformat() if al.created_at else None,
            }
            for al in audit_logs[:10]
        ],
        "integrations": {
            "hindsight": hindsight_status,
            "gemini": gemini_service.status_info(),
            "threat_intel": {"mode": "simulated_mvp_feed", "external_live": False},
        },
    }


@router.get("/agents")
def get_agents_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    agent_catalog = [
        {"name": "Detection Agent", "role": "Rule evaluation & multi-event incident correlation"},
        {"name": "Investigation Agent", "role": "Timeline reconstruction, sequence analysis & gap detection"},
        {"name": "Threat Intelligence Agent", "role": "Simulated IP/domain reputation & MITRE ATT&CK mapping"},
        {"name": "Hindsight Memory Agent", "role": "Historical recall & verified outcome retention"},
        {"name": "Response Agent", "role": "Prioritized defensive recommendations with approval gates"},
        {"name": "Orchestrator Agent", "role": "Coordinates multi-agent workflow & state transitions"},
    ]

    runs = db.query(AgentRun).order_by(AgentRun.started_at.desc()).limit(50).all()
    agents_summary = []
    for item in agent_catalog:
        agent_runs = [r for r in runs if r.agent_name == item["name"]]
        latest = agent_runs[0] if agent_runs else None
        avg_ms = (
            round(sum(r.execution_ms for r in agent_runs) / len(agent_runs))
            if agent_runs
            else 0
        )
        agents_summary.append({
            **item,
            "status": "Operational",
            "total_runs": db.query(AgentRun).filter(AgentRun.agent_name == item["name"]).count(),
            "avg_execution_ms": avg_ms,
            "last_run_at": latest.started_at.isoformat() if latest and latest.started_at else None,
            "last_output": latest.output_summary if latest else "Awaiting invocation",
        })

    return {
        "agents": agents_summary,
        "recent_runs": [
            {
                "id": r.id,
                "incident_id": r.incident_id,
                "agent_name": r.agent_name,
                "stage": r.stage,
                "status": r.status,
                "input_summary": r.input_summary,
                "output_summary": r.output_summary,
                "execution_ms": r.execution_ms,
                "error_message": r.error_message,
                "started_at": r.started_at.isoformat() if r.started_at else None,
            }
            for r in runs
        ],
    }


@router.get("/settings")
def get_settings_list(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst", "manager")),
):
    items = db.query(SystemSetting).all()
    return {
        "settings": [
            {
                "key": s.key,
                "value": s.value,
                "description": s.description,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
            }
            for s in items
        ],
        "integrations": {
            "hindsight": hindsight_manager.check_connection(),
            "gemini": gemini_service.status_info(),
        },
    }


@router.put("/settings")
def update_setting(
    payload: UpdateSettingRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    setting = db.query(SystemSetting).filter(SystemSetting.key == payload.key).first()
    if not setting:
        setting = SystemSetting(key=payload.key, value=payload.value, updated_by_id=current_user.id)
        db.add(setting)
    else:
        setting.value = payload.value
        setting.updated_by_id = current_user.id

    record_audit_log(
        db,
        action="CONFIGURATION_UPDATED",
        resource_type="system_setting",
        resource_id=payload.key,
        actor=current_user,
        details={"key": payload.key},
        request=request,
    )
    db.commit()
    return {"message": f"Setting '{payload.key}' saved.", "key": payload.key, "value": setting.value}


@router.get("/audit-logs")
def get_audit_logs(
    action: str | None = None,
    limit: int = Query(default=150, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "manager", "auditor")),
):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action.ilike(f"%{action.strip()}%"))
    logs = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return {
        "logs": [
            {
                "id": l.id,
                "actor_email": l.actor_email,
                "actor_role": l.actor_role,
                "action": l.action,
                "resource_type": l.resource_type,
                "resource_id": l.resource_id,
                "details": l.details or {},
                "ip_address": l.ip_address,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ],
        "total": len(logs),
    }


@router.get("/threat-intel")
def get_threat_intel_catalog(
    current_user: User = Depends(get_current_user),
):
    return {
        "mode": "simulated_mvp_feed",
        "disclaimer": "All threat intelligence feeds below are local simulated indicators for MVP demonstration.",
        "ips": [{"ip": ip, **meta} for ip, meta in SIMULATED_IP_REPUTATION.items()],
        "domains": [{"domain": dom, **meta} for dom, meta in SIMULATED_DOMAIN_REPUTATION.items()],
        "mitre_techniques": list(MITRE_ATTACK_MAPPING.values()),
    }
