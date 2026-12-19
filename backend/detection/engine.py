"""Deterministic rule-based Detection Engine & Incident Correlation helper."""

from datetime import timedelta
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from database.models import SecurityEvent, SystemSetting
from detection.rules import DEFAULT_DETECTION_RULES


def get_active_rules(db: Session) -> List[Dict[str, Any]]:
    setting = db.query(SystemSetting).filter(SystemSetting.key == "detection_rules").first()
    if setting and isinstance(setting.value, list):
        return setting.value
    return DEFAULT_DETECTION_RULES


def evaluate_security_event(
    db: Session,
    event: SecurityEvent,
    recent_events: Optional[List[SecurityEvent]] = None,
) -> Dict[str, Any]:
    """
    Evaluate a security event against configurable detection rules and historical context.
    Note: A single event indicator NEVER marks an event as 'Confirmed' attack automatically;
    suspicious events are marked 'Suspicious' and await correlation + investigation.
    """
    rules = get_active_rules(db)
    matched: List[Dict[str, Any]] = []
    reasons: List[str] = []
    total_risk = 0.0
    highest_severity = "Low"

    severity_rank = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}

    def bump_severity(new_sev: str) -> None:
        nonlocal highest_severity
        if severity_rank.get(new_sev, 1) > severity_rank.get(highest_severity, 1):
            highest_severity = new_sev

    if recent_events is None:
        ts = event.timestamp
        if ts.tzinfo is None:
            from datetime import timezone
            ts = ts.replace(tzinfo=timezone.utc)
        window_start = ts - timedelta(minutes=60)
        recent_events = (
            db.query(SecurityEvent)
            .filter(
                SecurityEvent.timestamp >= window_start,
                SecurityEvent.timestamp <= ts,
                SecurityEvent.id != event.id,
            )
            .all()
        )

    event_type = (event.event_type or "").lower()
    location = (event.location or "").strip()
    resource = (event.resource or "").lower()
    payload = event.raw_payload or {}

    for rule in rules:
        if not rule.get("enabled", True):
            continue
        rid = rule["rule_id"]
        rule_types = [t.lower() for t in rule.get("event_types", [])]

        if rid == "RULE-001" and event_type in rule_types:
            threshold = int(rule.get("threshold_count", 3))
            same_actor_failures = [
                e for e in recent_events
                if (e.event_type or "").lower() in rule_types
                and (
                    (event.username and e.username == event.username)
                    or (event.source_ip and e.source_ip == event.source_ip)
                )
            ]
            count_total = len(same_actor_failures) + 1
            if count_total >= threshold:
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"{count_total} failed login attempts detected for user '{event.username or 'unknown'}' "
                    f"from IP '{event.source_ip or 'unknown'}' within window (threshold: {threshold})."
                )
                total_risk += rule.get("risk_weight", 28)
                bump_severity(rule.get("severity", "High"))
            else:
                # Single failed login stays Normal/Low unless paired with other signals
                total_risk += 8

        elif rid == "RULE-002" and event_type in rule_types:
            anomalous_locs = [loc.lower() for loc in rule.get("anomalous_locations", [])]
            is_unusual_loc = any(loc in location.lower() for loc in anomalous_locs) or bool(payload.get("unusual_location"))
            if is_unusual_loc:
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"Successful authentication from anomalous location '{location or 'Unknown'}' "
                    f"(IP {event.source_ip or 'N/A'})."
                )
                total_risk += rule.get("risk_weight", 30)
                bump_severity(rule.get("severity", "High"))

        elif rid == "RULE-003" and event_type in rule_types:
            prior_failures = [
                e for e in recent_events
                if (e.event_type or "").lower() in ("failed_login", "auth_failure")
                and event.username and e.username == event.username
            ]
            if len(prior_failures) >= 2:
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"Successful login for '{event.username}' occurred immediately after {len(prior_failures)} "
                    "prior failed authentication attempts."
                )
                total_risk += rule.get("risk_weight", 35)
                bump_severity(rule.get("severity", "Critical"))

        elif rid == "RULE-004" and event_type in rule_types:
            keywords = [k.lower() for k in rule.get("sensitive_keywords", [])]
            if any(k in resource for k in keywords) or bool(payload.get("unexpected_resource")):
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"Unexpected access to sensitive resource '{event.resource}' by '{event.username or 'unknown'}'."
                )
                total_risk += rule.get("risk_weight", 26)
                bump_severity(rule.get("severity", "High"))

        elif rid == "RULE-005" and event_type in rule_types:
            matched.append({"rule_id": rid, "name": rule["name"]})
            reasons.append(
                f"Privilege escalation activity detected on '{event.resource or event.device_id}' "
                f"for '{event.username or 'unknown'}'."
            )
            total_risk += rule.get("risk_weight", 38)
            bump_severity(rule.get("severity", "Critical"))

        elif rid == "RULE-006" and event_type in rule_types:
            bytes_mb = payload.get("size_mb", 0)
            if bytes_mb >= 50 or payload.get("bulk_operation") or event_type in ("bulk_download", "archive_created"):
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"Unusual file activity ({event.action}) targeting '{event.resource}' "
                    f"({bytes_mb} MB)."
                )
                total_risk += rule.get("risk_weight", 25)
                bump_severity(rule.get("severity", "High"))

        elif rid == "RULE-007" and event_type in rule_types:
            bytes_mb = payload.get("bytes_out_mb", payload.get("size_mb", 0))
            if bytes_mb >= 25 or payload.get("suspicious_destination") or event_type in ("c2_beacon", "data_exfiltration", "dns_tunneling"):
                matched.append({"rule_id": rid, "name": rule["name"]})
                reasons.append(
                    f"Suspicious outbound traffic from '{event.device_id or event.source_ip}' "
                    f"to '{event.destination_ip or 'external host'}' ({bytes_mb} MB)."
                )
                total_risk += rule.get("risk_weight", 36)
                bump_severity(rule.get("severity", "Critical"))

    is_suspicious = len(matched) > 0
    if is_suspicious and highest_severity == "Low":
        highest_severity = "Medium"

    capped_risk = min(100.0, round(total_risk if is_suspicious else min(total_risk, 15.0), 1))

    return {
        "is_suspicious": is_suspicious,
        "status": "Suspicious" if is_suspicious else "Normal",
        "severity": highest_severity if is_suspicious else "Low",
        "risk_score": capped_risk,
        "matched_rules": matched,
        "detection_reason": " | ".join(reasons) if reasons else "Routine baseline activity; no anomaly rules triggered.",
    }
