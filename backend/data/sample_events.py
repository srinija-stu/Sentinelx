"""Simulated cybersecurity telemetry scenarios for SentinelX demonstration."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List


def get_initial_telemetry_scenarios() -> Dict[str, List[Dict[str, Any]]]:
    """
    Returns structured sample telemetry:
    1. baseline_normal: routine corporate activity
    2. historical_incident_1: confirmed account compromise (used to seed Hindsight memory)
    3. active_incident_2: new suspicious activity on a different account exhibiting similar patterns
    4. active_incident_3: privilege escalation + suspicious outbound transfer on finance endpoint
    """
    now = datetime.now(timezone.utc)

    baseline_normal = [
        {
            "event_uid": "EVT-BASE-001",
            "timestamp": now - timedelta(hours=5, minutes=40),
            "source": "IAM",
            "event_type": "successful_login",
            "username": "maya.patel@corp.local",
            "source_ip": "10.20.14.88",
            "destination_ip": "10.20.1.10",
            "location": "Bengaluru, IN",
            "device_id": "LAP-ENG-104",
            "resource": "sso-portal",
            "action": "MFA Login Succeeded",
            "raw_payload": {"mfa": "hardware_key"},
        },
        {
            "event_uid": "EVT-BASE-002",
            "timestamp": now - timedelta(hours=4, minutes=15),
            "source": "CloudTrail",
            "event_type": "resource_access",
            "username": "maya.patel@corp.local",
            "source_ip": "10.20.14.88",
            "destination_ip": "10.20.5.22",
            "location": "Bengaluru, IN",
            "device_id": "LAP-ENG-104",
            "resource": "git-repo/sentinel-core",
            "action": "Git Pull",
            "raw_payload": {"repo": "sentinel-core"},
        },
        {
            "event_uid": "EVT-BASE-003",
            "timestamp": now - timedelta(hours=3, minutes=10),
            "source": "VPN",
            "event_type": "successful_login",
            "username": "david.kim@corp.local",
            "source_ip": "172.16.40.12",
            "destination_ip": "10.20.1.5",
            "location": "Seattle, US",
            "device_id": "LAP-OPS-209",
            "resource": "corp-vpn-gateway",
            "action": "VPN Session Established",
            "raw_payload": {"mfa": "push_approved"},
        },
    ]

    # FIRST INCIDENT (Historical confirmed compromise -> retained in Hindsight memory)
    h1_base = now - timedelta(days=3, hours=4)
    historical_incident_1 = [
        {
            "event_uid": "EVT-H1-001",
            "timestamp": h1_base,
            "source": "IAM",
            "event_type": "failed_login",
            "username": "rachel.green@corp.local",
            "source_ip": "185.220.101.44",
            "destination_ip": "10.20.1.10",
            "location": "Moscow, RU",
            "device_id": "UNKNOWN-CLIENT",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 1},
        },
        {
            "event_uid": "EVT-H1-002",
            "timestamp": h1_base + timedelta(minutes=2),
            "source": "IAM",
            "event_type": "failed_login",
            "username": "rachel.green@corp.local",
            "source_ip": "185.220.101.44",
            "destination_ip": "10.20.1.10",
            "location": "Moscow, RU",
            "device_id": "UNKNOWN-CLIENT",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 2},
        },
        {
            "event_uid": "EVT-H1-003",
            "timestamp": h1_base + timedelta(minutes=4),
            "source": "IAM",
            "event_type": "failed_login",
            "username": "rachel.green@corp.local",
            "source_ip": "185.220.101.44",
            "destination_ip": "10.20.1.10",
            "location": "Moscow, RU",
            "device_id": "UNKNOWN-CLIENT",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 3},
        },
        {
            "event_uid": "EVT-H1-004",
            "timestamp": h1_base + timedelta(minutes=7),
            "source": "IAM",
            "event_type": "unusual_login",
            "username": "rachel.green@corp.local",
            "source_ip": "185.220.101.44",
            "destination_ip": "10.20.1.10",
            "location": "Moscow, RU",
            "device_id": "UNKNOWN-CLIENT",
            "resource": "sso-portal",
            "action": "SSO Login Succeeded (Anomalous Location)",
            "raw_payload": {"unusual_location": True, "mfa_bypass_method": "legacy_imap"},
        },
        {
            "event_uid": "EVT-H1-005",
            "timestamp": h1_base + timedelta(minutes=14),
            "source": "CloudTrail",
            "event_type": "resource_access",
            "username": "rachel.green@corp.local",
            "source_ip": "185.220.101.44",
            "destination_ip": "10.20.8.40",
            "location": "Moscow, RU",
            "device_id": "UNKNOWN-CLIENT",
            "resource": "vault/payroll-api-secrets",
            "action": "Secret Read Attempt",
            "raw_payload": {"unexpected_resource": True},
        },
    ]

    # SECOND INCIDENT (New suspicious incident on a different user -> recalls Incident 1!)
    h2_base = now - timedelta(minutes=45)
    active_incident_2 = [
        {
            "event_uid": "EVT-A2-001",
            "timestamp": h2_base,
            "source": "IAM",
            "event_type": "failed_login",
            "username": "alex.mercer@corp.local",
            "source_ip": "45.155.205.91",
            "destination_ip": "10.20.1.10",
            "location": "Bucharest, RO",
            "device_id": "LAP-FIN-312",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 1},
        },
        {
            "event_uid": "EVT-A2-002",
            "timestamp": h2_base + timedelta(minutes=2),
            "source": "IAM",
            "event_type": "failed_login",
            "username": "alex.mercer@corp.local",
            "source_ip": "45.155.205.91",
            "destination_ip": "10.20.1.10",
            "location": "Bucharest, RO",
            "device_id": "LAP-FIN-312",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 2},
        },
        {
            "event_uid": "EVT-A2-003",
            "timestamp": h2_base + timedelta(minutes=3),
            "source": "IAM",
            "event_type": "failed_login",
            "username": "alex.mercer@corp.local",
            "source_ip": "45.155.205.91",
            "destination_ip": "10.20.1.10",
            "location": "Bucharest, RO",
            "device_id": "LAP-FIN-312",
            "resource": "sso-portal",
            "action": "Password Verification Failed",
            "raw_payload": {"attempt": 3},
        },
        {
            "event_uid": "EVT-A2-004",
            "timestamp": h2_base + timedelta(minutes=6),
            "source": "IAM",
            "event_type": "unusual_login",
            "username": "alex.mercer@corp.local",
            "source_ip": "45.155.205.91",
            "destination_ip": "10.20.1.10",
            "location": "Bucharest, RO",
            "device_id": "LAP-FIN-312",
            "resource": "sso-portal",
            "action": "SSO Login Succeeded (Anomalous Location)",
            "raw_payload": {"unusual_location": True},
        },
        {
            "event_uid": "EVT-A2-005",
            "timestamp": h2_base + timedelta(minutes=11),
            "source": "CloudTrail",
            "event_type": "resource_access",
            "username": "alex.mercer@corp.local",
            "source_ip": "45.155.205.91",
            "destination_ip": "10.20.9.15",
            "location": "Bucharest, RO",
            "device_id": "LAP-FIN-312",
            "resource": "hr-records/executive-compensation",
            "action": "Sensitive Resource Read",
            "raw_payload": {"unexpected_resource": True},
        },
    ]

    # THIRD INCIDENT (Privilege escalation + bulk staging + outbound exfil)
    h3_base = now - timedelta(minutes=25)
    active_incident_3 = [
        {
            "event_uid": "EVT-A3-001",
            "timestamp": h3_base,
            "source": "EDR",
            "event_type": "privilege_escalation",
            "username": "svc-ci-runner@corp.local",
            "source_ip": "10.20.77.19",
            "destination_ip": "10.20.2.50",
            "location": "Internal Datacenter",
            "device_id": "SRV-BUILD-07",
            "resource": "iam-policy/prod-admin-role",
            "action": "Attempted Role Elevation",
            "raw_payload": {"sudo_attempt": True},
        },
        {
            "event_uid": "EVT-A3-002",
            "timestamp": h3_base + timedelta(minutes=5),
            "source": "DLP",
            "event_type": "file_activity",
            "username": "svc-ci-runner@corp.local",
            "source_ip": "10.20.77.19",
            "destination_ip": "10.20.2.50",
            "location": "Internal Datacenter",
            "device_id": "SRV-BUILD-07",
            "resource": "backup-s3/customer-pii-dump.tar.gz",
            "action": "Bulk Archive Staged",
            "raw_payload": {"size_mb": 420, "bulk_operation": True},
        },
        {
            "event_uid": "EVT-A3-003",
            "timestamp": h3_base + timedelta(minutes=9),
            "source": "Firewall",
            "event_type": "outbound_traffic",
            "username": "svc-ci-runner@corp.local",
            "source_ip": "10.20.77.19",
            "destination_ip": "103.214.112.19",
            "location": "Internal Datacenter",
            "device_id": "SRV-BUILD-07",
            "resource": "cdn-telemetry-sync.xyz:8443",
            "action": "Large Encrypted Outbound Transfer",
            "raw_payload": {"bytes_out_mb": 415, "suspicious_destination": True, "domain": "cdn-telemetry-sync.xyz"},
        },
    ]

    return {
        "baseline_normal": baseline_normal,
        "historical_incident_1": historical_incident_1,
        "active_incident_2": active_incident_2,
        "active_incident_3": active_incident_3,
    }
