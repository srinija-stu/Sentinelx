"""Agent 4: Hindsight Memory Agent — recalls historical incidents and retains confirmed lessons."""

from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from database.models import (
    AgentRun,
    Incident,
    IncidentOutcome,
    Investigation,
    MemoryReference,
    SecurityEvent,
)
from hindsight.client_wrapper import hindsight_manager


class HindsightMemoryAgent:
    name = "Hindsight Memory Agent"

    def recall_for_incident(
        self,
        db: Session,
        incident: Incident,
        events: List[SecurityEvent],
        investigation: Optional[Investigation] = None,
    ) -> Dict[str, Any]:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        event_patterns = sorted({(e.event_type or "").lower() for e in events if e.event_type})
        sequences = investigation.suspicious_sequences if investigation else []
        query = (
            f"{incident.title}. {incident.description or ''} "
            f"Patterns: {', '.join(event_patterns)}. "
            f"Sequences: {'; '.join(sequences)}."
        )

        recall_data = hindsight_manager.recall_memories(
            db,
            query=query,
            current_patterns=event_patterns,
            exclude_incident_id=incident.id,
            limit=5,
        )

        recalled_items = recall_data.get("results", [])
        # Replace previous recalled references for this incident so re-runs stay clean
        db.query(MemoryReference).filter(
            MemoryReference.incident_id == incident.id,
            MemoryReference.direction == "recalled",
        ).delete()

        stored_refs: List[MemoryReference] = []
        for item in recalled_items:
            ref = MemoryReference(
                incident_id=incident.id,
                memory_uid=item["memory_uid"],
                category=item.get("category", "incident"),
                direction="recalled",
                source_mode=item.get("source_mode", recall_data["mode"]),
                similarity_score=item.get("similarity_score", 0.0),
                title=item["title"],
                summary=item["summary"],
                lesson_learned=item.get("lesson_learned"),
                matched_patterns=item.get("matched_patterns", []),
                verified_actions=item.get("verified_actions", []),
                verified_outcome=item.get("verified_outcome"),
                hindsight_bank_id=hindsight_manager.bank_id,
            )
            db.add(ref)
            stored_refs.append(ref)

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="Historical Memory Recall",
                status="Completed",
                input_summary=f"Querying {recall_data['mode']} for patterns: {', '.join(event_patterns)}",
                output_summary=f"Retrieved {len(recalled_items)} relevant historical memory record(s) via {recall_data['mode']}.",
                execution_ms=elapsed_ms,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.flush()

        return {
            "mode": recall_data["mode"],
            "status": recall_data["status"],
            "recalled": recalled_items,
        }

    def retain_confirmed_outcome(
        self,
        db: Session,
        incident: Incident,
        events: List[SecurityEvent],
        outcome: IncidentOutcome,
        approved_actions: List[str],
    ) -> List[MemoryReference]:
        """
        Retain ONLY verified, confirmed incident outcomes into Hindsight memory.
        Creates structured memories across the 4 categories: incident, context, action, outcome.
        Strips sensitive secrets/tokens/PII beyond operational role/pattern descriptors.
        """
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        patterns = sorted({(e.event_type or "").lower() for e in events if e.event_type})
        # Avoid duplicate retention for the same incident
        existing_retained = (
            db.query(MemoryReference)
            .filter(
                MemoryReference.incident_id == incident.id,
                MemoryReference.direction == "retained",
            )
            .all()
        )
        if existing_retained:
            return existing_retained

        created_refs: List[MemoryReference] = []

        categories_payload = [
            (
                "incident",
                f"{incident.incident_uid}: {incident.title}",
                (
                    f"Confirmed {outcome.outcome_label} ({incident.severity} severity). "
                    f"Correlated {len(events)} telemetry events exhibiting patterns: {', '.join(patterns)}. "
                    f"Root cause: {outcome.root_cause}"
                ),
            ),
            (
                "context",
                f"Attack Context — {incident.incident_uid}",
                (
                    f"Telemetry sources involved: {', '.join(sorted({e.source for e in events}))}. "
                    f"Pattern sequence observed across authentication/resource layers with risk score {incident.risk_score}."
                ),
            ),
            (
                "action",
                f"Verified Containment Actions — {incident.incident_uid}",
                (
                    f"Manager-approved actions executed: {', '.join(approved_actions) if approved_actions else 'Investigative review and monitoring'}."
                ),
            ),
            (
                "outcome",
                f"Verified Outcome & Lessons — {incident.incident_uid}",
                (
                    f"Final outcome: {outcome.outcome_label} (Effectiveness {outcome.effectiveness_rating}/5). "
                    f"Lesson: {outcome.lessons_learned}"
                ),
            ),
        ]

        for category, title, summary in categories_payload:
            ref = hindsight_manager.retain_memory(
                db,
                incident_id=incident.id,
                category=category,
                title=title,
                summary=summary,
                lesson_learned=outcome.lessons_learned,
                matched_patterns=patterns,
                verified_actions=approved_actions,
                verified_outcome=outcome.outcome_label,
                tags=[category, outcome.outcome_label.lower().replace(" ", "_"), *patterns],
            )
            created_refs.append(ref)

        incident.hindsight_retained = True
        outcome.retained_to_memory = True

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="Confirmed Outcome Retention",
                status="Completed",
                input_summary=f"Retaining confirmed outcome '{outcome.outcome_label}' for {incident.incident_uid}",
                output_summary=f"Stored {len(created_refs)} structured memories (incident, context, action, outcome).",
                execution_ms=elapsed_ms,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.flush()
        return created_refs


hindsight_agent = HindsightMemoryAgent()
