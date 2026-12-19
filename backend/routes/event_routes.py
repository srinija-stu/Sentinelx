"""Security events ingestion, simulation, and querying routes."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from agents.detection_agent import detection_agent
from agents.orchestrator import orchestrator_agent
from auth.dependencies import get_current_user, require_roles
from database.connection import get_db
from database.models import SecurityEvent, User
from services.audit_service import record_audit_log

router = APIRouter(prefix="/api/events", tags=["Security Events"])


class CreateEventRequest(BaseModel):
    source: str = "IAM"
    event_type: str
    username: Optional[str] = None
    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None
    location: Optional[str] = None
    device_id: Optional[str] = None
    resource: Optional[str] = None
    action: str
    raw_payload: Dict[str, Any] = Field(default_factory=dict)


class SimulateScenarioRequest(BaseModel):
    scenario: str = "account_compromise_chain"
    target_user: str = "jordan.taylor@corp.local"
    source_ip: str = "185.220.101.44"
    location: str = "Moscow, RU"
    device_id: str = "LAP-FIN-408"
    auto_investigate: bool = True


def serialize_event(ev: SecurityEvent) -> dict:
    return {
        "id": ev.id,
        "event_uid": ev.event_uid,
        "timestamp": ev.timestamp.isoformat() if ev.timestamp else None,
        "source": ev.source,
        "event_type": ev.event_type,
        "username": ev.username,
        "source_ip": ev.source_ip,
        "destination_ip": ev.destination_ip,
        "location": ev.location,
        "device_id": ev.device_id,
        "resource": ev.resource,
        "action": ev.action,
        "status": ev.status,
        "severity": ev.severity,
        "risk_score": ev.risk_score,
        "detection_reason": ev.detection_reason,
        "matched_rules": ev.matched_rules or [],
        "raw_payload": ev.raw_payload or {},
        "incident_ids": [link.incident_id for link in ev.incident_links],
    }


@router.get("")
def list_events(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = None,
    event_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(SecurityEvent)
    if status_filter:
        query = query.filter(SecurityEvent.status == status_filter)
    if severity:
        query = query.filter(SecurityEvent.severity == severity)
    if event_type:
        query = query.filter(SecurityEvent.event_type == event_type)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            (SecurityEvent.username.ilike(pattern))
            | (SecurityEvent.source_ip.ilike(pattern))
            | (SecurityEvent.resource.ilike(pattern))
            | (SecurityEvent.action.ilike(pattern))
            | (SecurityEvent.event_uid.ilike(pattern))
        )

    events = query.order_by(SecurityEvent.timestamp.desc()).limit(limit).all()
    return {
        "events": [serialize_event(e) for e in events],
        "total": len(events),
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def ingest_event(
    payload: CreateEventRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst")),
):
    ev = SecurityEvent(
        event_uid=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        timestamp=datetime.now(timezone.utc),
        source=payload.source,
        event_type=payload.event_type,
        username=payload.username,
        source_ip=payload.source_ip,
        destination_ip=payload.destination_ip,
        location=payload.location,
        device_id=payload.device_id,
        resource=payload.resource,
        action=payload.action,
        raw_payload=payload.raw_payload,
    )
    db.add(ev)
    db.flush()

    result = detection_agent.process_event(db, ev)
    record_audit_log(
        db,
        action="EVENT_INGESTED",
        resource_type="security_event",
        resource_id=ev.event_uid,
        actor=current_user,
        details={
            "event_type": ev.event_type,
            "severity": ev.severity,
            "status": ev.status,
            "incident_id": result["incident"].id if result["incident"] else None,
        },
        request=request,
    )
    db.commit()
    db.refresh(ev)

    return {
        "message": "Security event ingested and evaluated by Detection Agent.",
        "event": serialize_event(ev),
        "correlated_incident_id": result["incident"].id if result["incident"] else None,
        "correlated_incident_uid": result["incident"].incident_uid if result["incident"] else None,
    }


@router.post("/simulate", status_code=status.HTTP_201_CREATED)
def simulate_security_events(
    payload: SimulateScenarioRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "analyst")),
):
    """Simulate a realistic multi-event attack chain for live SOC & Hindsight demonstration."""
    now = datetime.now(timezone.utc)
    scenario = payload.scenario.strip().lower()
    batch: List[Dict[str, Any]] = []

    if scenario == "account_compromise_chain":
        batch = [
            {
                "source": "IAM",
                "event_type": "failed_login",
                "username": payload.target_user,
                "source_ip": payload.source_ip,
                "destination_ip": "10.20.1.10",
                "location": payload.location,
                "device_id": payload.device_id,
                "resource": "sso-portal",
                "action": "Password Verification Failed",
                "timestamp": now - timedelta(minutes=8),
                "raw_payload": {"attempt": 1, "simulated": True},
            },
            {
                "source": "IAM",
                "event_type": "failed_login",
                "username": payload.target_user,
                "source_ip": payload.source_ip,
                "destination_ip": "10.20.1.10",
                "location": payload.location,
                "device_id": payload.device_id,
                "resource": "sso-portal",
                "action": "Password Verification Failed",
                "timestamp": now - timedelta(minutes=6),
                "raw_payload": {"attempt": 2, "simulated": True},
            },
            {
                "source": "IAM",
                "event_type": "failed_login",
                "username": payload.target_user,
                "source_ip": payload.source_ip,
                "destination_ip": "10.20.1.10",
                "location": payload.location,
                "device_id": payload.device_id,
                "resource": "sso-portal",
                "action": "Password Verification Failed",
                "timestamp": now - timedelta(minutes=4),
                "raw_payload": {"attempt": 3, "simulated": True},
            },
            {
                "source": "IAM",
                "event_type": "unusual_login",
                "username": payload.target_user,
                "source_ip": payload.source_ip,
                "destination_ip": "10.20.1.10",
                "location": payload.location,
                "device_id": payload.device_id,
                "resource": "sso-portal",
                "action": "SSO Login Succeeded (Anomalous Location)",
                "timestamp": now - timedelta(minutes=2),
                "raw_payload": {"unusual_location": True, "simulated": True},
            },
            {
                "source": "CloudTrail",
                "event_type": "resource_access",
                "username": payload.target_user,
                "source_ip": payload.source_ip,
                "destination_ip": "10.20.8.40",
                "location": payload.location,
                "device_id": payload.device_id,
                "resource": "vault/payroll-secrets",
                "action": "Sensitive Resource Accessed",
                "timestamp": now,
                "raw_payload": {"unexpected_resource": True, "simulated": True},
            },
        ]
    elif scenario == "exfiltration_chain":
        batch = [
            {
                "source": "EDR",
                "event_type": "privilege_escalation",
                "username": payload.target_user,
                "source_ip": "10.20.33.14",
                "destination_ip": "10.20.2.10",
                "location": "Corporate HQ",
                "device_id": payload.device_id,
                "resource": "iam-policy/prod-admin",
                "action": "Unauthorized Privilege Elevation",
                "timestamp": now - timedelta(minutes=6),
                "raw_payload": {"simulated": True},
            },
            {
                "source": "DLP",
                "event_type": "file_activity",
                "username": payload.target_user,
                "source_ip": "10.20.33.14",
                "destination_ip": "10.20.2.10",
                "location": "Corporate HQ",
                "device_id": payload.device_id,
                "resource": "backup-s3/customer-pii.zip",
                "action": "Bulk Archive Created",
                "timestamp": now - timedelta(minutes=3),
                "raw_payload": {"size_mb": 280, "bulk_operation": True, "simulated": True},
            },
            {
                "source": "Firewall",
                "event_type": "outbound_traffic",
                "username": payload.target_user,
                "source_ip": "10.20.33.14",
                "destination_ip": "91.199.212.52",
                "location": "Corporate HQ",
                "device_id": payload.device_id,
                "resource": "cdn-telemetry-sync.xyz:443",
                "action": "Large Outbound Data Transfer",
                "timestamp": now,
                "raw_payload": {"bytes_out_mb": 275, "suspicious_destination": True, "domain": "cdn-telemetry-sync.xyz", "simulated": True},
            },
        ]
    else:
        batch = [
            {
                "source": "IAM",
                "event_type": "successful_login",
                "username": payload.target_user,
                "source_ip": "10.20.14.50",
                "destination_ip": "10.20.1.10",
                "location": "Bengaluru, IN",
                "device_id": payload.device_id,
                "resource": "sso-portal",
                "action": "Routine MFA Login",
                "timestamp": now,
                "raw_payload": {"simulated": True},
            }
        ]

    created_events = []
    correlated_incident = None
    for item in batch:
        ev = SecurityEvent(
            event_uid=f"SIM-{uuid.uuid4().hex[:8].upper()}",
            **item,
        )
        db.add(ev)
        db.flush()
        res = detection_agent.process_event(db, ev)
        created_events.append(ev)
        if res["incident"]:
            correlated_incident = res["incident"]

    orchestration_result = None
    if correlated_incident and payload.auto_investigate:
        orchestration_result = orchestrator_agent.run_investigation_pipeline(
            db, correlated_incident, actor=current_user, force=True
        )

    record_audit_log(
        db,
        action="SIMULATION_EXECUTED",
        resource_type="security_event",
        resource_id=correlated_incident.incident_uid if correlated_incident else "baseline",
        actor=current_user,
        details={
            "scenario": scenario,
            "events_created": len(created_events),
            "target_user": payload.target_user,
            "auto_investigate": payload.auto_investigate,
        },
        request=request,
    )
    db.commit()

    return {
        "message": f"Simulated {len(created_events)} telemetry events ({scenario}).",
        "events": [serialize_event(e) for e in created_events],
        "incident": {
            "id": correlated_incident.id,
            "incident_uid": correlated_incident.incident_uid,
            "title": correlated_incident.title,
            "severity": correlated_incident.severity,
            "status": correlated_incident.status,
        }
        if correlated_incident
        else None,
        "orchestration": orchestration_result,
    }
