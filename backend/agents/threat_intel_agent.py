"""Agent 3: Threat Intelligence Agent — enriches investigations with simulated TI feeds & MITRE ATT&CK."""

from datetime import datetime, timezone
import time
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from data.threat_intel_db import (
    SIMULATED_DOMAIN_REPUTATION,
    lookup_ip_simulated,
    lookup_mitre_for_events,
)
from database.models import AgentRun, Evidence, Incident, Investigation, SecurityEvent


class ThreatIntelAgent:
    name = "Threat Intelligence Agent"

    def enrich(
        self,
        db: Session,
        incident: Incident,
        events: List[SecurityEvent],
        investigation: Investigation,
    ) -> Dict[str, Any]:
        started = datetime.now(timezone.utc)
        t0 = time.perf_counter()

        unique_ips = sorted(
            {
                ip
                for e in events
                for ip in (e.source_ip, e.destination_ip)
                if ip
            }
        )
        ip_reports = [lookup_ip_simulated(ip) for ip in unique_ips]

        domains_checked: List[Dict[str, Any]] = []
        for e in events:
            domain = (e.raw_payload or {}).get("domain")
            if domain:
                match = SIMULATED_DOMAIN_REPUTATION.get(domain)
                if match:
                    domains_checked.append({"domain": domain, "simulated": True, **match})
                else:
                    domains_checked.append({
                        "domain": domain,
                        "reputation": "Unclassified",
                        "confidence": 35,
                        "category": "Not listed in simulated feed",
                        "source": "Simulated Threat Feed (MVP)",
                        "simulated": True,
                    })

        mitre_techniques = lookup_mitre_for_events([e.event_type for e in events])

        malicious_ips = [r for r in ip_reports if r.get("reputation") == "Malicious"]
        intel_payload: Dict[str, Any] = {
            "mode": "simulated_mvp_feed",
            "disclaimer": (
                "Enriched using SentinelX local simulated threat intelligence dataset. "
                "No external commercial TI APIs were queried in MVP mode."
            ),
            "ip_reputation": ip_reports,
            "domain_reputation": domains_checked,
            "mitre_attack": mitre_techniques,
            "threat_level": "High" if malicious_ips or domains_checked else "Moderate",
        }

        investigation.threat_intel_json = intel_payload

        for mal in malicious_ips:
            existing_ev = (
                db.query(Evidence)
                .filter(
                    Evidence.incident_id == incident.id,
                    Evidence.evidence_type == "Threat Intelligence",
                    Evidence.indicator == mal["ip"],
                )
                .first()
            )
            if not existing_ev:
                db.add(
                    Evidence(
                        incident_id=incident.id,
                        evidence_type="Threat Intelligence",
                        title=f"Simulated TI Match: {mal['ip']} ({mal['reputation']})",
                        description=f"{mal['category']} (Confidence {mal['confidence']}%, ASN {mal.get('asn', 'N/A')})",
                        indicator=mal["ip"],
                        metadata_json=mal,
                        collected_by=self.name,
                    )
                )

        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        db.add(
            AgentRun(
                incident_id=incident.id,
                agent_name=self.name,
                stage="Threat Intelligence & MITRE Mapping",
                status="Completed",
                input_summary=f"Checked {len(unique_ips)} IPs, {len(domains_checked)} domains",
                output_summary=(
                    f"Simulated TI check: {len(malicious_ips)} malicious IPs, "
                    f"{len(mitre_techniques)} MITRE ATT&CK techniques mapped."
                ),
                execution_ms=elapsed_ms,
                started_at=started,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.flush()
        return intel_payload


threat_intel_agent = ThreatIntelAgent()
