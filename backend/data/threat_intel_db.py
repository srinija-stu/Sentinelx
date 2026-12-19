"""Simulated Threat Intelligence & MITRE ATT&CK reference dataset for MVP."""

from typing import Any, Dict, List

SIMULATED_IP_REPUTATION: Dict[str, Dict[str, Any]] = {
    "185.220.101.44": {
        "reputation": "Malicious",
        "confidence": 92,
        "category": "Tor Exit Node / Credential Stuffing",
        "asn": "AS205100",
        "country": "RU",
        "source": "Simulated Threat Feed (MVP)",
    },
    "45.155.205.91": {
        "reputation": "Malicious",
        "confidence": 88,
        "category": "Brute Force & SSH/IAM Scanner",
        "asn": "AS49877",
        "country": "RO",
        "source": "Simulated Threat Feed (MVP)",
    },
    "91.199.212.52": {
        "reputation": "Suspicious",
        "confidence": 74,
        "category": "Unverified Cloud Proxy / Exfil Relay",
        "asn": "AS57043",
        "country": "NL",
        "source": "Simulated Threat Feed (MVP)",
    },
    "103.214.112.19": {
        "reputation": "Malicious",
        "confidence": 85,
        "category": "Known C2 Staging Infrastructure",
        "asn": "AS138997",
        "country": "SG",
        "source": "Simulated Threat Feed (MVP)",
    },
}

SIMULATED_DOMAIN_REPUTATION: Dict[str, Dict[str, Any]] = {
    "cdn-telemetry-sync.xyz": {
        "reputation": "Malicious",
        "confidence": 90,
        "category": "Data Exfiltration Drop Zone",
        "source": "Simulated Threat Feed (MVP)",
    },
    "auth-sso-verify.top": {
        "reputation": "Suspicious",
        "confidence": 78,
        "category": "Lookalike Phishing Infrastructure",
        "source": "Simulated Threat Feed (MVP)",
    },
}

MITRE_ATTACK_MAPPING: Dict[str, Dict[str, str]] = {
    "failed_login": {
        "technique_id": "T1110",
        "name": "Brute Force",
        "tactic": "Credential Access",
        "description": "Adversaries may use brute force techniques to gain access to accounts when passwords are unknown.",
    },
    "unusual_login": {
        "technique_id": "T1078",
        "name": "Valid Accounts",
        "tactic": "Initial Access",
        "description": "Adversaries may obtain and abuse credentials of existing accounts as a means of gaining Initial Access.",
    },
    "successful_login": {
        "technique_id": "T1078",
        "name": "Valid Accounts",
        "tactic": "Persistence",
        "description": "Authenticated session established using valid user credentials, potentially compromised.",
    },
    "resource_access": {
        "technique_id": "T1087",
        "name": "Account & Resource Discovery",
        "tactic": "Discovery",
        "description": "Adversaries may attempt to enumerate and access sensitive internal resources or repositories.",
    },
    "privilege_escalation": {
        "technique_id": "T1548",
        "name": "Abuse Elevation Control Mechanism",
        "tactic": "Privilege Escalation",
        "description": "Adversaries may circumvent mechanisms designed to control elevate privileges to gain higher-level permissions.",
    },
    "file_activity": {
        "technique_id": "T1074",
        "name": "Data Staged",
        "tactic": "Collection",
        "description": "Adversaries may stage collected data in a central location or directory prior to exfiltration.",
    },
    "bulk_download": {
        "technique_id": "T1074",
        "name": "Data Staged",
        "tactic": "Collection",
        "description": "Bulk retrieval and archiving of sensitive documents prior to outbound transfer.",
    },
    "outbound_traffic": {
        "technique_id": "T1041",
        "name": "Exfiltration Over C2 Channel",
        "tactic": "Exfiltration",
        "description": "Adversaries may steal data by exfiltrating it over an existing command and control channel.",
    },
}


def lookup_ip_simulated(ip_address: str) -> Dict[str, Any]:
    if not ip_address:
        return {"ip": None, "reputation": "Unknown", "simulated": True, "source": "Simulated Threat Feed (MVP)"}
    if ip_address in SIMULATED_IP_REPUTATION:
        return {"ip": ip_address, "simulated": True, **SIMULATED_IP_REPUTATION[ip_address]}
    if ip_address.startswith(("10.", "192.168.", "172.16.")):
        return {
            "ip": ip_address,
            "reputation": "Internal / Private",
            "confidence": 100,
            "category": "Corporate LAN / VPN Pool",
            "source": "Simulated Threat Feed (MVP)",
            "simulated": True,
        }
    return {
        "ip": ip_address,
        "reputation": "Unclassified External",
        "confidence": 40,
        "category": "No known bad indicator in local simulated feed",
        "source": "Simulated Threat Feed (MVP)",
        "simulated": True,
    }


def lookup_mitre_for_events(event_types: List[str]) -> List[Dict[str, str]]:
    seen = set()
    techniques: List[Dict[str, str]] = []
    for et in event_types:
        key = (et or "").lower()
        mapping = MITRE_ATTACK_MAPPING.get(key)
        if mapping and mapping["technique_id"] not in seen:
            seen.add(mapping["technique_id"])
            techniques.append(mapping)
    return techniques
