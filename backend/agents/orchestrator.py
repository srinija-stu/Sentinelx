"""Agent 6: Orchestrator Agent — coordinates the end-to-end multi-agent investigation pipeline."""

from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from agents.hindsight_agent import hindsight_agent
from agents.investigation_agent import investigation_agent
from agents.response_agent import response_agent
from agents.threat_intel_agent import threat_intel_agent
from database.models import (
    AgentRun,
    Incident,
    IncidentEvent,
    SecurityEvent,
    User,
)
from services.audit_service import record_audit_log


class OrchestratorAgent:
    name = "Orchestrator Agent"

    def run_investigation_pipeline(
        self,
        db: Session,
        incident: Incident,
        actor: Optional[User] = None,
        force: bool = False,
    ) -> Dict[str, Any]:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        # Prevent accidental duplicate runs if already investigated unless force=True
        if not force and incident.status == "Pending Approval" and incident.investigations:
            return {
                "skipped": True,
                "reason": "Incident already investigated and awaiting Manager Approval. Pass force=true to re-run.",
                "incident_uid": incident.incident_uid,
            }

        event_links = (
            db.query(IncidentEvent)
            .filter(IncidentEvent.incident_id == incident.id)
            .all()
        )
        events: List[SecurityEvent] = [link.event for link in event_links if link.event is not None]

        if not events:
            raise ValueError(f"Incident {incident.incident_uid} has no correlated security events.")

        # Mark linked events as Under Investigation unless already Confirmed/Resolved
        for ev in events:
            if ev.status in ("Normal", "Suspicious"):
                ev.status = "Under Investigation"

        incident.status = "Under Investigation"
        if actor and actor.role == "analyst" and not incident.assigned_analyst_id:
            incident.assigned_analyst_id = actor.id
        db.flush()

        stage_errors: List[str] = []

        # Stage 1: Investigation Agent
        investigation = investigation_agent.investigate(db, incident, events, investigator=actor)

        # Stage 2: Threat Intelligence Agent
        try:
            threat_intel = threat_intel_agent.enrich(db, incident, events, investigation)
        except Exception as exc:
            stage_errors.append(f"Threat Intel Agent error: {exc}")
            threat_intel = {"mode": "error", "mitre_attack": [], "ip_reputation": []}

        # Stage 3: Hindsight Memory Recall
        try:
            recall_result = hindsight_agent.recall_for_incident(db, incident, events, investigation)
            recalled_memories = recall_result.get("recalled", [])
        except Exception as exc:
            stage_errors.append(f"Hindsight Memory Agent error: {exc}")
            recall_result = {"mode": "error", "recalled": []}
            recalled_memories = []

        # Stage 4: Response Agent
        actions = response_agent.recommend(
            db,
            incident=incident,
            events=events,
            investigation=investigation,
            threat_intel=threat_intel,
            recalled_memories=recalled_memories,
            requested_by=actor,
        )

        # Transition incident status cleanly for human-in-the-loop review
        has_pending_approvals = any(a.requires_approval for a in actions) or any(
            a.decision == "Pending" for a in incident.approvals
        )
        incident.status = "Pending Approval" if has_pending_approvals else "Under Investigation"

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="End-to-End Multi-Agent Orchestration",
                status="Completed" if not stage_errors else "Completed with Warnings",
                input_summary=f"Orchestrated pipeline for {incident.incident_uid} ({len(events)} events)",
                output_summary=(
                    f"Completed Investigation -> Threat Intel -> Hindsight Recall ({len(recalled_memories)} matches) "
                    f"-> Response ({len(actions)} actions). Status: {incident.status}."
                ),
                execution_ms=elapsed_ms,
                error_message="; ".join(stage_errors) if stage_errors else None,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )

        if actor:
            record_audit_log(
                db,
                action="ORCHESTRATOR_INVESTIGATION_RUN",
                resource_type="incident",
                resource_id=incident.incident_uid,
                actor=actor,
                details={
                    "events_analyzed": len(events),
                    "recalled_memories": len(recalled_memories),
                    "actions_generated": len(actions),
                    "new_status": incident.status,
                },
            )

        db.flush()
        return {
            "skipped": False,
            "incident_uid": incident.incident_uid,
            "status": incident.status,
            "investigation_id": investigation.id,
            "recalled_memories_count": len(recalled_memories),
            "memory_mode": recall_result.get("mode"),
            "actions_generated": len(actions),
            "execution_ms": elapsed_ms,
            "warnings": stage_errors,
        }


orchestrator_agent = OrchestratorAgent()
