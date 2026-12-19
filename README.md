# SentinelX — Agentic AI Cybersecurity Investigation & Response Platform

SentinelX is a full-stack mini Security Operations Centre (SOC) platform built with **React + Vite + Tailwind CSS** and **FastAPI + SQLAlchemy + SQLite (PostgreSQL-ready)**. It demonstrates how six specialized AI agents collaborate to detect suspicious telemetry, correlate incidents, recall lessons from confirmed past incidents using **Hindsight memory**, propose defensive responses, and enforce human-in-the-loop **Security Manager** approvals with an immutable audit trail.

---

## 1. Key Implemented Features (MVP)

- **Single Shared Login & Backend RBAC (`/login`)**:
  - One login page routes users automatically based on their database role (`admin` → `/admin/dashboard`, `analyst` → `/analyst/dashboard`, `manager` → `/manager/dashboard`, `auditor` → `/auditor/dashboard`).
  - Passwords hashed with `bcrypt`; sessions stored in signed HTTP-only JWT cookies.
  - Backend enforces permissions on every route (`auditor` is strictly read-only across UI and API).
- **Six Coordinated AI Agents**:
  1. **Detection Agent** (`backend/agents/detection_agent.py`): Evaluates telemetry against 7 configurable Python rules (`RULE-001`–`RULE-007`), records exact `detection_reason` and `matched_rules`, avoids labeling single indicators as confirmed attacks, and correlates related events into incidents.
  2. **Investigation Agent** (`backend/agents/investigation_agent.py`): Builds chronological timelines, detects multi-stage suspicious sequences, flags missing evidence, and generates reports (via Google Gemini when `GEMINI_API_KEY` is configured and reachable, or `deterministic-soc-engine` fallback).
  3. **Threat Intelligence Agent** (`backend/agents/threat_intel_agent.py`): Maps events to MITRE ATT&CK techniques and checks IPs/domains against a clearly labelled **Simulated MVP Threat Feed**.
  4. **Hindsight Memory Agent** (`backend/agents/hindsight_agent.py`): Integrates `hindsight-client` (`1.3.2`) to store confirmed lessons across four categories (`incident`, `context`, `action`, `outcome`) and recall similar historical incidents. Falls back transparently to a local TF-IDF + pattern similarity engine when the external Hindsight server is unreachable.
  5. **Response Agent** (`backend/agents/response_agent.py`): Generates prioritized defensive actions informed by recalled Hindsight lessons and queues containment actions for Manager approval.
  6. **Orchestrator Agent** (`backend/agents/orchestrator.py`): Coordinates the pipeline sequentially, maintains incident state, prevents duplicate runs, and logs execution history in `agent_runs`.
- **Hindsight Memory Learning Demo (Seeded Out of the Box)**:
  - **Incident 1 (`INC-2026-0001`, `rachel.green@corp.local`)**: Confirmed account compromise (failed logins → anomalous Moscow login → payroll vault read), approved by Manager, resolved, and retained into Hindsight memory.
  - **Incident 2 (`INC-2026-0002`, `alex.mercer@corp.local`)**: New suspicious chain automatically recalls Incident 1, compares patterns side-by-side, and guides Response Agent recommendations.
  - **Incident 3 (`INC-2026-0003`, `svc-ci-runner@corp.local`)**: Open privilege escalation + data staging + outbound transfer case ready for live Analyst triage.
- **Manager Approval Centre & Immutable Audit Trail**:
  - Managers approve, reject, or request additional investigation on proposed response actions and confirm final incident outcomes (updating application state only in MVP—no unapproved real-world infrastructure changes).
  - Append-only `audit_logs` table with CSV report exports (`/api/reports/incidents?format=csv`, `/api/reports/audit?format=csv`).

---

## 2. Future Integrations (Beyond MVP)

- Live SIEM, EDR, and CloudTrail webhook ingestion.
- Live commercial Threat Intelligence APIs (VirusTotal, AbuseIPDB, AlienVault OTX).
- Automated SOAR playbooks (Okta/Entra ID session revocation, firewall isolation) gated behind approved change tickets.
- Self-service email password reset flow.
- PostgreSQL database deployment (update `DATABASE_URL` in `backend/.env`).

---

## 3. Project Structure

```text
SentinelX/
├── backend/
│   ├── main.py                   # FastAPI entrypoint, CORS, lifespan seeding
│   ├── config.py                 # Pydantic settings loaded from backend/.env
│   ├── requirements.txt          # Python dependencies
│   ├── .env.example              # Environment variable template
│   ├── auth/                     # Password hashing, JWT cookies, RBAC dependencies
│   ├── database/                 # SQLAlchemy engine, 13 ORM models, demo seed script
│   ├── detection/                # Configurable Python rules & evaluation engine
│   ├── hindsight/                # hindsight-client wrapper + local TF-IDF fallback
│   ├── agents/                   # Detection, Investigation, Threat Intel, Hindsight, Response, Orchestrator
│   ├── services/                 # Append-only audit logger & Gemini wrapper
│   ├── data/                     # Simulated telemetry scenarios & simulated Threat Intel / MITRE DB
│   ├── routes/                   # REST API routers (auth, users, events, incidents, memory, approvals, reports, system)
│   └── tests/                    # Pytest integration suite
└── frontend/
    ├── package.json              # React, Vite, Tailwind, Recharts, Lucide, Axios, React Router
    ├── vite.config.js            # Dev server & /api proxy to http://127.0.0.1:8000
    └── src/
        ├── App.jsx               # Role-protected routes
        ├── context/              # AuthContext session provider
        ├── services/             # Axios API client helpers
        ├── components/           # ProtectedRoute, severity/status/role badges, KPI cards
        ├── layouts/              # Shared SOC sidebar, top bar, notifications, logout
        └── pages/
            ├── Login.jsx         # Single login portal
            ├── admin/            # Overview, User Management, Settings
            ├── analyst/          # Overview, Event Timeline
            ├── manager/          # Overview, Approval Centre, Risk Assessment, Team Performance
            ├── auditor/          # Overview, Approval History, Investigation Reports (read-only)
            └── shared/           # Events, Incidents, 7-tab Incident Detail, Hindsight Memory, Threat Intel, Agents, Audit, Reports, Recommendations
```

---

## 4. Database Schema (`backend/database/models.py`)

`users`, `security_events`, `incidents`, `incident_events`, `investigations`, `evidence`, `agent_runs`, `memory_references`, `response_actions`, `approvals`, `incident_outcomes`, `audit_logs`, `system_settings`.

---

## 5. Key API Endpoints

| Area | Endpoints |
| :--- | :--- |
| **Auth** | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password` |
| **Users** | `GET /api/users`, `GET /api/users/roster`, `POST /api/users`, `PUT /api/users/{id}`, `DELETE /api/users/{id}` |
| **Events** | `GET /api/events`, `POST /api/events`, `POST /api/events/simulate` |
| **Incidents** | `GET /api/incidents`, `GET /api/incidents/{id}`, `POST /api/incidents`, `PUT /api/incidents/{id}`, `POST /api/incidents/{id}/investigate`, `GET /api/incidents/{id}/investigation`, `POST /api/incidents/{id}/notes`, `POST /api/incidents/{id}/outcome` |
| **Memory** | `GET /api/memory`, `POST /api/memory/retain`, `POST /api/memory/recall` |
| **Approvals** | `GET /api/approvals`, `POST /api/approvals/{id}/decision` |
| **Reports** | `GET /api/reports/incidents?format=csv`, `GET /api/reports/audit?format=csv`, `GET /api/reports/compliance` |
| **System** | `GET /api/system/overview`, `GET /api/system/agents`, `GET /api/system/settings`, `PUT /api/system/settings`, `GET /api/system/audit-logs`, `GET /api/system/threat-intel` |

---

## 6. Setup & Running Locally

### Prerequisites
- Python 3.12+
- Node.js 20+ / npm

### 1. Backend Setup (FastAPI + SQLite)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```
- FastAPI Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
- Application URL: `http://localhost:5173`

### 3. Optional External AI / Memory Configuration (`backend/.env`)
- `GEMINI_API_KEY`: Enables live Google Gemini narrative synthesis in the Investigation Agent (falls back to deterministic SOC synthesis if unset).
- `HINDSIGHT_BASE_URL` / `HINDSIGHT_API_KEY`: Connects to a live Hindsight server (falls back to local TF-IDF similarity engine if unreachable).

---

## 7. Demo Accounts (Seeded Automatically)

| Role | Email | Password | Dashboard Route |
| :--- | :--- | :--- | :--- |
| Administrator | `admin@sentinelx.demo` | `Admin@SentinelX2026!` | `/admin/dashboard` |
| SOC Analyst | `analyst@sentinelx.demo` | `Analyst@SentinelX2026!` | `/analyst/dashboard` |
| SOC Analyst (Tier-1) | `analyst2@sentinelx.demo` | `Analyst2@SentinelX2026!` | `/analyst/dashboard` |
| Security Manager | `manager@sentinelx.demo` | `Manager@SentinelX2026!` | `/manager/dashboard` |
| Security Auditor (Read-Only) | `auditor@sentinelx.demo` | `Auditor@SentinelX2026!` | `/auditor/dashboard` |

---

## 8. Running Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

Frontend production build verification:
```powershell
cd frontend
npm run build
```
