"""Agent 2: Investigation Agent — correlates events, builds timelines, identifies gaps, and summarizes findings."""

from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from database.models import AgentRun, Incident, Investigation, SecurityEvent, User
from services.gemini_service import gemini_service


class InvestigationAgent:
    name = "Investigation Agent"

    def investigate(
        self,
        db: Session,
        incident: Incident,
        events: List[SecurityEvent],
        investigator: Optional[User] = None,
    ) -> Investigation:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        sorted_events = sorted(
            events,
            key=lambda e: e.timestamp.replace(tzinfo=timezone.utc) if e.timestamp.tzinfo is None else e.timestamp,
        )
        timeline = [
            {
                "timestamp": ev.timestamp.isoformat(),
                "event_uid": ev.event_uid,
                "source": ev.source,
                "event_type": ev.event_type,
                "username": ev.username,
                "device_id": ev.device_id,
                "source_ip": ev.source_ip,
                "location": ev.location,
                "resource": ev.resource,
                "action": ev.action,
                "severity": ev.severity,
                "reason": ev.detection_reason,
            }
            for ev in sorted_events
        ]

        sequences = self._identify_suspicious_sequences(sorted_events)
        missing_info = self._identify_missing_information(incident, sorted_events)

        event_summary_text = "; ".join(
            f"{e.event_type} ({e.action} from {e.source_ip} / {e.location})"
            for e in sorted_events[:10]
        )

        fallback_summary = (
            f"Automated investigation of {incident.incident_uid} ({incident.title}) correlated "
            f"{len(sorted_events)} security events targeting account '{incident.affected_user or 'N/A'}' "
            f"and device '{incident.affected_device or 'N/A'}'. "
            f"Identified {len(sequences)} suspicious behavioral sequence(s): "
            f"{' | '.join(sequences) if sequences else 'Single-stage anomaly under observation.'} "
            f"Evidence requires analyst review and human confirmation before irreversible containment."
        )

        ai_result = gemini_service.generate_structured_summary(
            prompt=(
                f"Summarize this SOC incident investigation based ONLY on the facts below.\n"
                f"Incident: {incident.incident_uid} - {incident.title}\n"
                f"User: {incident.affected_user}, Device: {incident.affected_device}, IP: {incident.source_ip}\n"
                f"Events: {event_summary_text}\n"
                f"Detected Sequences: {sequences}\n"
                f"Missing Info: {missing_info}\n"
                f"Return JSON with key 'summary' (concise 3-4 sentence analytical report)."
            ),
            fallback_payload={"summary": fallback_summary},
        )

        existing = (
            db.query(Investigation)
            .filter(Investigation.incident_id == incident.id)
            .order_by(Investigation.created_at.desc())
            .first()
        )

        if existing:
            existing.summary = ai_result["data"].get("summary", fallback_summary)
            existing.timeline_json = timeline
            existing.suspicious_sequences = sequences
            existing.missing_information = missing_info
            existing.ai_model_used = ai_result["model"]
            existing.status = "Completed"
            if investigator:
                existing.investigator_id = investigator.id
            investigation = existing
        else:
            investigation = Investigation(
                incident_id=incident.id,
                investigator_id=investigator.id if investigator else None,
                summary=ai_result["data"].get("summary", fallback_summary),
                timeline_json=timeline,
                suspicious_sequences=sequences,
                missing_information=missing_info,
                threat_intel_json={},
                analyst_notes=[],
                ai_model_used=ai_result["model"],
                status="Completed",
            )
            db.add(investigation)

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="Correlation & Timeline Reconstruction",
                status="Completed",
                input_summary=f"{len(sorted_events)} correlated events for {incident.incident_uid}",
                output_summary=f"Generated timeline ({len(timeline)} entries), {len(sequences)} sequences, {len(missing_info)} gaps.",
                execution_ms=elapsed_ms,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.flush()
        return investigation

    @staticmethod
    def _identify_suspicious_sequences(events: List[SecurityEvent]) -> List[str]:
        types = [(e.event_type or "").lower() for e in events]
        sequences: List[str] = []

        if "failed_login" in types and ("unusual_login" in types or "successful_login" in types):
            sequences.append("Credential Guessing -> Successful Authentication from Anomalous Context")
        if ("unusual_login" in types or "successful_login" in types) and "resource_access" in types:
            sequences.append("Suspicious Session Establishment -> Sensitive Resource Enumeration/Access")
        if "privilege_escalation" in types and ("file_activity" in types or "bulk_download" in types):
            sequences.append("Privilege Escalation Attempt -> Confidential Data Staging")
        if ("file_activity" in types or "bulk_download" in types) and "outbound_traffic" in types:
            sequences.append("Data Staging -> High-Volume Outbound Network Exfiltration")
        if not sequences and len(events) >= 2:
            sequences.append(f"Multi-event anomaly chain ({len(events)} correlated telemetry records)")
        return sequences

    @staticmethod
    def _identify_missing_information(incident: Incident, events: List[SecurityEvent]) -> List[str]:
        gaps: List[str] = []
        sources = {e.source for e in events}
        if "EDR" not in sources:
            gaps.append("Endpoint EDR process tree and parent-child command execution telemetry not yet collected.")
        if any((e.event_type or "").lower() in ("unusual_login", "successful_login") for e in events):
            gaps.append("Out-of-band confirmation from account owner regarding travel/VPN usage is pending.")
        if any((e.event_type or "").lower() == "outbound_traffic" for e in events):
            gaps.append("Full packet capture / TLS SNI inspection beyond firewall metadata is unavailable in MVP.")
        if not gaps:
            gaps.append("Validate business justification with department asset owner before final closure.")
        return gaps


investigation_agent = InvestigationAgent()
