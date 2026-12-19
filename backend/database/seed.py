"""Database initialization and realistic SOC demo data seeding."""

from datetime import datetime, timedelta, timezone
import logging

from sqlalchemy.orm import Session

from agents.detection_agent import detection_agent
from agents.hindsight_agent import hindsight_agent
from agents.orchestrator import orchestrator_agent
from auth.security import hash_password
from data.sample_events import get_initial_telemetry_scenarios
from database.connection import Base, SessionLocal, engine
from database.models import (
    Approval,
    Incident,
    IncidentOutcome,
    ResponseAction,
    SecurityEvent,
    SystemSetting,
    User,
)
from detection.rules import DEFAULT_DETECTION_RULES
from services.audit_service import record_audit_log

logger = logging.getLogger(__name__)


def seed_database(db: Session) -> None:
    """Seed initial demo users, detection rules, telemetry, and Hindsight memory showcase."""
    # 1. Seed System Settings
    if not db.query(SystemSetting).filter(SystemSetting.key == "detection_rules").first():
        db.add(
            SystemSetting(
                key="detection_rules",
                value=DEFAULT_DETECTION_RULES,
                description="Configurable Python detection rules evaluated by the Detection Agent.",
            )
        )
    if not db.query(SystemSetting).filter(SystemSetting.key == "platform_config").first():
        db.add(
            SystemSetting(
                key="platform_config",
                value={
                    "auto_correlate_window_minutes": 180,
                    "require_manager_approval_for_containment": True,
                    "hindsight_auto_recall": True,
                    "hindsight_retain_confirmed_only": True,
                    "simulation_mode": True,
                },
                description="Core SentinelX platform behavior and safety guardrails.",
            )
        )
    db.flush()

    # 2. Seed Users (if empty)
    if db.query(User).count() == 0:
        demo_users = [
            User(
                email="admin@sentinelx.demo",
                full_name="Elena Vance",
                password_hash=hash_password("Admin@SentinelX2026!"),
                role="admin",
                department="Platform Security & IAM",
                is_active=True,
            ),
            User(
                email="analyst@sentinelx.demo",
                full_name="Marcus Chen",
                password_hash=hash_password("Analyst@SentinelX2026!"),
                role="analyst",
                department="SOC Tier-2 Investigation",
                is_active=True,
            ),
            User(
                email="analyst2@sentinelx.demo",
                full_name="Priya Nair",
                password_hash=hash_password("Analyst2@SentinelX2026!"),
                role="analyst",
                department="SOC Tier-1 Triage",
                is_active=True,
            ),
            User(
                email="manager@sentinelx.demo",
                full_name="Sophia Sterling",
                password_hash=hash_password("Manager@SentinelX2026!"),
                role="manager",
                department="Cyber Defense Operations",
                is_active=True,
            ),
            User(
                email="auditor@sentinelx.demo",
                full_name="Arthur Pendelton",
                password_hash=hash_password("Auditor@SentinelX2026!"),
                role="auditor",
                department="GRC & Security Compliance",
                is_active=True,
            ),
        ]
        db.add_all(demo_users)
        db.flush()
        record_audit_log(
            db,
            action="SYSTEM_SEED_USERS",
            resource_type="system",
            resource_id="users",
            actor_email="system@sentinelx.local",
            actor_role="system",
            details={"seeded_count": len(demo_users)},
        )

    admin_user = db.query(User).filter(User.email == "admin@sentinelx.demo").first()
    analyst_user = db.query(User).filter(User.email == "analyst@sentinelx.demo").first()
    analyst2_user = db.query(User).filter(User.email == "analyst2@sentinelx.demo").first()
    manager_user = db.query(User).filter(User.email == "manager@sentinelx.demo").first()

    # 3. Seed Sample Telemetry & Demonstration Incidents (if empty)
    if db.query(SecurityEvent).count() == 0:
        scenarios = get_initial_telemetry_scenarios()

        # 3a. Baseline normal events
        for item in scenarios["baseline_normal"]:
            ev = SecurityEvent(**item)
            db.add(ev)
            db.flush()
            detection_agent.process_event(db, ev)

        # 3b. Historical Incident 1 (Confirmed Compromise -> Retained in Hindsight)
        inc1: Incident | None = None
        h1_events = []
        for item in scenarios["historical_incident_1"]:
            ev = SecurityEvent(**item)
            db.add(ev)
            db.flush()
            res = detection_agent.process_event(db, ev)
            h1_events.append(ev)
            if res["incident"]:
                inc1 = res["incident"]

        if inc1:
            inc1.assigned_analyst_id = analyst_user.id if analyst_user else None
            orchestrator_agent.run_investigation_pipeline(db, inc1, actor=analyst_user, force=True)

            # Manager approves containment actions on Incident 1
            for app in db.query(Approval).filter(Approval.incident_id == inc1.id).all():
                app.decision = "Approved"
                app.reviewer_id = manager_user.id if manager_user else None
                app.reason = "Verified unauthorized Moscow Tor login followed by payroll vault read. Approved containment."
                app.business_risk_assessment = "High — potential payroll API key exposure."
                app.decided_at = datetime.now(timezone.utc) - timedelta(days=3, hours=2)
                if app.response_action:
                    app.response_action.status = "Approved (Simulated Execution)"

            # Mark events and incident confirmed & resolved
            for ev in h1_events:
                ev.status = "Resolved"
            inc1.status = "Resolved"
            inc1.is_compromise_confirmed = True
            inc1.resolved_at = datetime.now(timezone.utc) - timedelta(days=3, hours=1)

            outcome1 = IncidentOutcome(
                incident_id=inc1.id,
                confirmed_by_id=manager_user.id if manager_user else None,
                outcome_label="Confirmed Compromise",
                root_cause=(
                    "Credential stuffing against legacy IMAP fallback bypassed hardware MFA, "
                    "allowing unauthorized access to payroll vault secrets."
                ),
                lessons_learned=(
                    "When 3+ failed logins are followed by an anomalous foreign login and sensitive vault access, "
                    "immediately revoke SSO refresh tokens, rotate accessed vault secrets, and disable legacy auth protocols."
                ),
                effectiveness_rating=5,
                retained_to_memory=True,
                confirmed_at=datetime.now(timezone.utc) - timedelta(days=3, hours=1),
            )
            db.add(outcome1)
            db.flush()

            approved_titles = [
                ra.title
                for ra in db.query(ResponseAction)
                .filter(ResponseAction.incident_id == inc1.id, ResponseAction.requires_approval == True)
                .all()
            ]
            hindsight_agent.retain_confirmed_outcome(
                db,
                incident=inc1,
                events=h1_events,
                outcome=outcome1,
                approved_actions=approved_titles,
            )

        # 3c. Active Incident 2 (Alex Mercer -> Investigated by Orchestrator -> Recalls Incident 1!)
        inc2: Incident | None = None
        for item in scenarios["active_incident_2"]:
            ev = SecurityEvent(**item)
            db.add(ev)
            db.flush()
            res = detection_agent.process_event(db, ev)
            if res["incident"]:
                inc2 = res["incident"]

        if inc2:
            inc2.assigned_analyst_id = analyst_user.id if analyst_user else None
            orchestrator_agent.run_investigation_pipeline(db, inc2, actor=analyst_user, force=True)

        # 3d. Active Incident 3 (CI Runner Privilege Escalation -> Open for live analyst triage)
        inc3: Incident | None = None
        for item in scenarios["active_incident_3"]:
            ev = SecurityEvent(**item)
            db.add(ev)
            db.flush()
            res = detection_agent.process_event(db, ev)
            if res["incident"]:
                inc3 = res["incident"]

        if inc3:
            inc3.assigned_analyst_id = analyst2_user.id if analyst2_user else None
            inc3.status = "Open"

        record_audit_log(
            db,
            action="DEMO_TELEMETRY_SEEDED",
            resource_type="system",
            resource_id="incidents",
            actor=admin_user,
            details={
                "historical_confirmed_incident": inc1.incident_uid if inc1 else None,
                "active_recalled_incident": inc2.incident_uid if inc2 else None,
                "open_triage_incident": inc3.incident_uid if inc3 else None,
            },
        )

    db.commit()


def init_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
