"""Agent 5: Response Agent — generates prioritized defensive recommendations requiring manager approval."""

from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from database.models import (
    AgentRun,
    Approval,
    Incident,
    Investigation,
    ResponseAction,
    SecurityEvent,
    User,
)


class ResponseAgent:
    name = "Response Agent"

    def recommend(
        self,
        db: Session,
        incident: Incident,
        events: List[SecurityEvent],
        investigation: Investigation,
        threat_intel: Dict[str, Any],
        recalled_memories: List[Dict[str, Any]],
        requested_by: Optional[User] = None,
    ) -> List[ResponseAction]:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        event_types = {(e.event_type or "").lower() for e in events}
        memory_note = None
        if recalled_memories:
            top = recalled_memories[0]
            memory_note = (
                f"Informed by {top['memory_uid']} ({top['title']}, similarity {int(round(top['similarity_score'] * 100))}%): "
                f"prior verified actions [{', '.join(top.get('verified_actions') or [])}] resulted in '{top.get('verified_outcome')}'."
            )

        candidates: List[Dict[str, Any]] = [
            {
                "title": "Review Authentication & SSO Session Logs",
                "action_type": "log_review",
                "description": (
                    f"Inspect full authentication history, MFA challenge metadata, and token issuance "
                    f"for '{incident.affected_user or 'affected entity'}' over the past 24 hours."
                ),
                "rationale": "Establishes whether MFA bypass or credential stuffing preceded session creation.",
                "priority": "High",
                "business_impact": "None — read-only investigative action.",
                "requires_approval": False,
            },
            {
                "title": "Verify Account Owner Activity Out-of-Band",
                "action_type": "owner_verification",
                "description": (
                    f"Contact '{incident.affected_user or 'account owner'}' via verified corporate channel "
                    f"to confirm whether login from '{incident.source_ip}' was authorized."
                ),
                "rationale": "Prevents false-positive disruption before revoking active business sessions.",
                "priority": "High",
                "business_impact": "Minimal — brief user confirmation check.",
                "requires_approval": False,
            },
        ]

        if event_types & {"failed_login", "unusual_login", "successful_login", "resource_access"}:
            candidates.extend([
                {
                    "title": "Revoke Suspicious Active Sessions (Requires Approval)",
                    "action_type": "revoke_sessions",
                    "description": (
                        f"Invalidate all active SSO/VPN refresh tokens and sessions for "
                        f"'{incident.affected_user or 'affected account'}' upon Manager approval."
                    ),
                    "rationale": (
                        "Terminates potential attacker persistence immediately without altering account directory state."
                    ),
                    "priority": "Critical" if incident.severity in ("High", "Critical") else "High",
                    "business_impact": "Medium — user will need to re-authenticate cleanly.",
                    "requires_approval": True,
                },
                {
                    "title": "Reset Account Credentials & Enforce Phishing-Resistant MFA",
                    "action_type": "reset_credentials",
                    "description": (
                        f"Trigger mandatory credential rotation and revoke legacy auth tokens for "
                        f"'{incident.affected_user or 'affected account'}' (simulated in MVP)."
                    ),
                    "rationale": (
                        "Neutralizes compromised password material following repeated failed logins and anomalous access."
                    ),
                    "priority": "Critical",
                    "business_impact": "Medium — temporary user sign-in interruption during reset.",
                    "requires_approval": True,
                },
            ])

        if event_types & {"privilege_escalation", "file_activity", "bulk_download", "outbound_traffic"}:
            candidates.extend([
                {
                    "title": "Quarantine Endpoint / Restrict Account Permissions",
                    "action_type": "restrict_access",
                    "description": (
                        f"Temporarily restrict elevated IAM policies on '{incident.affected_user or 'service account'}' "
                        f"and isolate host '{incident.affected_device or 'endpoint'}' pending forensic triage."
                    ),
                    "rationale": "Halts privilege abuse and prevents further data staging or external exfiltration.",
                    "priority": "Critical",
                    "business_impact": "High — pauses CI/CD or workstation network connectivity until cleared.",
                    "requires_approval": True,
                },
                {
                    "title": "Audit Affected Data Repositories & Egress Destinations",
                    "action_type": "review_resources",
                    "description": (
                        "Inventory accessed secrets, PII archives, and outbound IP/domain destinations for compliance impact."
                    ),
                    "rationale": "Quantifies potential data exposure for incident reporting and regulatory review.",
                    "priority": "High",
                    "business_impact": "Low — internal security audit task.",
                    "requires_approval": True,
                },
            ])

        # Avoid duplicating identical action types on re-runs
        existing_types = {
            ra.action_type
            for ra in db.query(ResponseAction).filter(ResponseAction.incident_id == incident.id).all()
        }

        created_actions: List[ResponseAction] = []
        for item in candidates:
            if item["action_type"] in existing_types:
                continue
            ra = ResponseAction(
                incident_id=incident.id,
                title=item["title"],
                action_type=item["action_type"],
                description=item["description"],
                rationale=item["rationale"],
                priority=item["priority"],
                business_impact=item["business_impact"],
                requires_approval=item["requires_approval"],
                status="Pending Approval" if item["requires_approval"] else "Recommended (Advisory)",
                recommended_by=self.name,
                memory_influence=memory_note,
            )
            db.add(ra)
            db.flush()
            created_actions.append(ra)

            if item["requires_approval"]:
                db.add(
                    Approval(
                        incident_id=incident.id,
                        response_action_id=ra.id,
                        requested_by_id=requested_by.id if requested_by else None,
                        decision="Pending",
                    )
                )

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="Defensive Response Recommendation",
                status="Completed",
                input_summary=(
                    f"Analyzed investigation + {len(recalled_memories)} historical memories for {incident.incident_uid}"
                ),
                output_summary=(
                    f"Generated {len(created_actions)} new response recommendation(s); "
                    f"{sum(1 for a in created_actions if a.requires_approval)} queued for Manager Approval."
                ),
                execution_ms=elapsed_ms,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.flush()
        return created_actions


response_agent = ResponseAgent()
