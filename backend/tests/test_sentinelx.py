"""Comprehensive end-to-end API & agentic workflow tests for SentinelX."""

import os
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use isolated test SQLite database
TEST_DB = BACKEND_DIR / "test_sentinelx.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["SEED_DEMO_DATA"] = "true"

from config import get_settings
get_settings.cache_clear()

from database.connection import Base, engine, SessionLocal
from database.seed import seed_database
from main import app


@pytest.fixture(scope="module")
def client():
    if TEST_DB.exists():
        TEST_DB.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    with TestClient(app) as c:
        yield c

    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


def login_as(client: TestClient, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_login_all_four_roles_and_redirects(client: TestClient):
    cases = [
        ("admin@sentinelx.demo", "Admin@SentinelX2026!", "admin", "/admin/dashboard"),
        ("analyst@sentinelx.demo", "Analyst@SentinelX2026!", "analyst", "/analyst/dashboard"),
        ("manager@sentinelx.demo", "Manager@SentinelX2026!", "manager", "/manager/dashboard"),
        ("auditor@sentinelx.demo", "Auditor@SentinelX2026!", "auditor", "/auditor/dashboard"),
    ]
    for email, pwd, role, redirect in cases:
        res = login_as(client, email, pwd)
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["user"]["role"] == role
        assert data["redirect_path"] == redirect
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["email"] == email
        out = client.post("/api/auth/logout")
        assert out.status_code == 200


def test_invalid_login_fails_and_audits(client: TestClient):
    res = login_as(client, "analyst@sentinelx.demo", "WrongPassword!")
    assert res.status_code == 401

    login_as(client, "admin@sentinelx.demo", "Admin@SentinelX2026!")
    logs = client.get("/api/system/audit-logs?action=LOGIN_FAILED").json()["logs"]
    assert len(logs) >= 1
    client.post("/api/auth/logout")


def test_auditor_strictly_read_only(client: TestClient):
    res = login_as(client, "auditor@sentinelx.demo", "Auditor@SentinelX2026!")
    assert res.status_code == 200

    # Read endpoints succeed
    assert client.get("/api/incidents").status_code == 200
    assert client.get("/api/memory").status_code == 200
    assert client.get("/api/approvals").status_code == 200
    assert client.get("/api/system/audit-logs").status_code == 200

    # Write endpoints MUST fail with 403
    assert client.post("/api/events", json={"event_type": "failed_login", "action": "test"}).status_code == 403
    assert client.post("/api/incidents", json={"title": "Test Incident"}).status_code == 403
    assert client.post("/api/incidents/1/investigate").status_code == 403
    assert client.post("/api/approvals/1/decision", json={"decision": "Approved", "reason": "test"}).status_code == 403
    assert client.post("/api/memory/recall", json={"query": "test"}).status_code == 403
    assert client.put("/api/system/settings", json={"key": "x", "value": {}}).status_code == 403
    client.post("/api/auth/logout")


def test_rbac_user_management_admin_only(client: TestClient):
    login_as(client, "analyst@sentinelx.demo", "Analyst@SentinelX2026!")
    assert client.get("/api/users").status_code == 403
    assert client.post("/api/approvals/1/decision", json={"decision": "Approved", "reason": "test"}).status_code == 403

    login_as(client, "admin@sentinelx.demo", "Admin@SentinelX2026!")
    res = client.post(
        "/api/users",
        json={
            "email": "new.analyst@sentinelx.demo",
            "full_name": "Jordan Lee",
            "password": "TempPass@2026!",
            "role": "analyst",
        },
    )
    assert res.status_code == 201
    new_id = res.json()["user"]["id"]
    assert client.delete(f"/api/users/{new_id}").status_code == 200
    client.post("/api/auth/logout")


def test_detection_single_indicator_not_confirmed(client: TestClient):
    login_as(client, "analyst@sentinelx.demo", "Analyst@SentinelX2026!")
    res = client.post(
        "/api/events",
        json={
            "source": "IAM",
            "event_type": "failed_login",
            "username": "single.user@corp.local",
            "source_ip": "10.20.99.5",
            "location": "Bengaluru, IN",
            "action": "Single Typo Password Failure",
        },
    )
    assert res.status_code == 201
    ev = res.json()["event"]
    assert ev["status"] != "Confirmed"
    assert ev["status"] == "Normal"


def test_seeded_hindsight_recall_demonstration(client: TestClient):
    login_as(client, "analyst@sentinelx.demo", "Analyst@SentinelX2026!")
    incidents = client.get("/api/incidents").json()["incidents"]
    inc2 = next((i for i in incidents if "alex.mercer" in (i.get("affected_user") or "")), None)
    assert inc2 is not None
    detail = client.get(f"/api/incidents/{inc2['id']}").json()["incident"]

    recalled = [m for m in detail["memory_references"] if m["direction"] == "recalled"]
    assert len(recalled) >= 1
    assert any("rachel.green" in (m.get("summary") or "") or "INC-2026-0001" in (m.get("title") or "") for m in recalled)
    assert any(ra.get("memory_influence") for ra in detail["response_actions"])


def test_simulate_investigate_manager_approve_and_retain(client: TestClient):
    # 1. Analyst simulates a brand-new account compromise chain
    login_as(client, "analyst@sentinelx.demo", "Analyst@SentinelX2026!")
    sim = client.post(
        "/api/events/simulate",
        json={
            "scenario": "account_compromise_chain",
            "target_user": "sophia.lin@corp.local",
            "source_ip": "185.220.101.44",
            "location": "Moscow, RU",
            "auto_investigate": True,
        },
    )
    assert sim.status_code == 201
    sim_data = sim.json()
    inc_id = sim_data["incident"]["id"]
    assert sim_data["orchestration"]["recalled_memories_count"] >= 1

    # 2. Analyst adds note
    note_res = client.post(f"/api/incidents/{inc_id}/notes", json={"note": "Confirmed anomalous Tor exit IP."})
    assert note_res.status_code == 200

    # 3. Manager approves pending actions & confirms outcome -> retains into Hindsight
    login_as(client, "manager@sentinelx.demo", "Manager@SentinelX2026!")
    detail = client.get(f"/api/incidents/{inc_id}").json()["incident"]
    pending_apps = [a for a in detail["approvals"] if a["decision"] == "Pending"]
    assert len(pending_apps) >= 1

    for ap in pending_apps:
        dec = client.post(
            f"/api/approvals/{ap['id']}/decision",
            json={
                "decision": "Approved",
                "reason": "Verified compromise indicators matching historical Incident 1.",
                "business_risk_assessment": "High risk of payroll secret exposure.",
            },
        )
        assert dec.status_code == 200

    outcome_res = client.post(
        f"/api/incidents/{inc_id}/outcome",
        json={
            "outcome_label": "Confirmed Compromise",
            "root_cause": "Credential stuffing followed by legacy auth bypass.",
            "lessons_learned": "Immediately revoke tokens and rotate vault secrets on Tor login.",
            "effectiveness_rating": 5,
            "retain_to_hindsight": True,
        },
    )
    assert outcome_res.status_code == 200
    assert outcome_res.json()["incident"]["hindsight_retained"] is True


def test_csv_report_exports(client: TestClient):
    login_as(client, "auditor@sentinelx.demo", "Auditor@SentinelX2026!")
    inc_csv = client.get("/api/reports/incidents?format=csv")
    assert inc_csv.status_code == 200
    assert "text/csv" in inc_csv.headers["content-type"]
    assert "incident_uid" in inc_csv.text

    audit_csv = client.get("/api/reports/audit?format=csv")
    assert audit_csv.status_code == 200
    assert "actor_email" in audit_csv.text
