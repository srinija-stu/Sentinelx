"""Agent 1: Detection Agent — evaluates telemetry and correlates suspicious events into incidents."""

from datetime import datetime, timedelta, timezone
import time
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from database.models import AgentRun, Evidence, Incident, IncidentEvent, SecurityEvent
from detection.engine import evaluate_security_event


class DetectionAgent:
    name = "Detection Agent"

    def process_event(self, db: Session, event: SecurityEvent) -> Dict[str, Any]:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        evaluation = evaluate_security_event(db, event)
        event.status = evaluation["status"]
        event.severity = evaluation["severity"]
        event.risk_score = evaluation["risk_score"]
        event.matched_rules = evaluation["matched_rules"]
        event.detection_reason = evaluation["detection_reason"]
        db.flush()

        correlated_incident: Optional[Incident] = None
        if evaluation["is_suspicious"]:
            correlated_incident = self._correlate_to_incident(db, event, evaluation)

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        run = AgentRun(
            incident_id=correlated_incident.id if correlated_incident else None,
            agent_name=self.name,
            stage="Event Evaluation & Correlation",
            status="Completed",
            input_summary=f"Event {event.event_uid} ({event.event_type}) for {event.username or 'unknown'}",
            output_summary=(
                f"Flagged {event.severity} ({event.status}); risk={event.risk_score}. "
                + (f"Linked to {correlated_incident.incident_uid}." if correlated_incident else "No incident required.")
            ),
            execution_ms=elapsed_ms,
            started_at=started,
            completed_at=datetime.now(timezone.utc),
        )
        db.add(run)
        db.flush()

        return {
            "event": event,
            "evaluation": evaluation,
            "incident": correlated_incident,
        }

    def _correlate_to_incident(
        self,
        db: Session,
        event: SecurityEvent,
        evaluation: Dict[str, Any],
    ) -> Incident:
        ts = event.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        window_start = ts - timedelta(hours=3)
        active_statuses = ("Open", "Under Investigation", "Pending Approval")

        candidate_incidents = (
            db.query(Incident)
            .filter(
                Incident.status.in_(active_statuses),
                Incident.detection_time >= window_start,
            )
            .order_by(Incident.detection_time.desc())
            .all()
        )

        matched_incident: Optional[Incident] = None
        correlation_reason = ""
        for inc in candidate_incidents:
            if event.username and inc.affected_user == event.username:
                matched_incident = inc
                correlation_reason = f"Correlated by affected user ({event.username}) within 3h window"
                break
            if event.source_ip and inc.source_ip == event.source_ip and not event.source_ip.startswith("10."):
                matched_incident = inc
                correlation_reason = f"Correlated by external source IP ({event.source_ip})"
                break
            if event.device_id and event.device_id != "UNKNOWN-CLIENT" and inc.affected_device == event.device_id:
                matched_incident = inc
                correlation_reason = f"Correlated by affected device ({event.device_id})"
                break

        sev_rank = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}

        if not matched_incident:
            count = db.query(Incident).count() + 1
            inc_uid = f"INC-2026-{count:04d}"
            title = self._build_incident_title(event, evaluation)
            matched_incident = Incident(
                incident_uid=inc_uid,
                title=title,
                description=evaluation["detection_reason"],
                severity=evaluation["severity"],
                status="Open",
                affected_user=event.username,
                affected_device=event.device_id,
                source_ip=event.source_ip,
                detection_time=event.timestamp,
                risk_score=evaluation["risk_score"],
            )
            db.add(matched_incident)
            db.flush()
            correlation_reason = "Initial triggering suspicious event"
        else:
            if sev_rank.get(evaluation["severity"], 1) > sev_rank.get(matched_incident.severity, 1):
                matched_incident.severity = evaluation["severity"]
            matched_incident.risk_score = min(
                100.0,
                round(max(matched_incident.risk_score, evaluation["risk_score"]) + 8.0, 1),
            )
            # Upgrade title when multiple indicators correlate
            if event.event_type in ("unusual_login", "resource_access", "outbound_traffic", "privilege_escalation"):
                matched_incident.description = (
                    f"{matched_incident.description}\n+ {evaluation['detection_reason']}"
                )

        existing_link = (
            db.query(IncidentEvent)
            .filter(
                IncidentEvent.incident_id == matched_incident.id,
                IncidentEvent.event_id == event.id,
            )
            .first()
        )
        if not existing_link:
            db.add(
                IncidentEvent(
                    incident_id=matched_incident.id,
                    event_id=event.id,
                    correlation_reason=correlation_reason,
                )
            )
            db.add(
                Evidence(
                    incident_id=matched_incident.id,
                    event_id=event.id,
                    evidence_type="Security Telemetry",
                    title=f"{event.source}: {event.action}",
                    description=evaluation["detection_reason"],
                    indicator=event.source_ip or event.resource or event.username,
                    metadata_json={
                        "event_uid": event.event_uid,
                        "event_type": event.event_type,
                        "matched_rules": evaluation["matched_rules"],
                    },
                    collected_by=self.name,
                )
            )
        db.flush()
        return matched_incident

    @staticmethod
    def _build_incident_title(event: SecurityEvent, evaluation: Dict[str, Any]) -> str:
        rule_name = evaluation["matched_rules"][0]["name"] if evaluation["matched_rules"] else "Suspicious Activity"
        actor = event.username or event.device_id or event.source_ip or "Unknown Entity"
        return f"{rule_name} — {actor}"


detection_agent = DetectionAgent()
