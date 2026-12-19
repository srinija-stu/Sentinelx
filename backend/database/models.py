"""SQLAlchemy ORM models for SentinelX (SQLite & PostgreSQL compatible)."""

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database.connection import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(150), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, index=True)  # admin, analyst, manager, auditor
    department = Column(String(100), default="Security Operations", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    assigned_incidents = relationship("Incident", back_populates="assigned_analyst", foreign_keys="Incident.assigned_analyst_id")
    audit_logs = relationship("AuditLog", back_populates="actor")


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id = Column(Integer, primary_key=True, index=True)
    event_uid = Column(String(64), unique=True, nullable=False, index=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    source = Column(String(100), nullable=False)  # IAM, EDR, Firewall, VPN, CloudTrail, DLP
    event_type = Column(String(100), nullable=False, index=True)
    username = Column(String(150), nullable=True, index=True)
    source_ip = Column(String(64), nullable=True, index=True)
    destination_ip = Column(String(64), nullable=True)
    location = Column(String(150), nullable=True)
    device_id = Column(String(100), nullable=True, index=True)
    resource = Column(String(255), nullable=True)
    action = Column(String(100), nullable=False)
    status = Column(String(40), default="Normal", nullable=False, index=True)
    severity = Column(String(20), default="Low", nullable=False, index=True)
    risk_score = Column(Float, default=0.0, nullable=False)
    detection_reason = Column(Text, nullable=True)
    matched_rules = Column(JSON, default=list, nullable=False)
    raw_payload = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident_links = relationship("IncidentEvent", back_populates="event", cascade="all, delete-orphan")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_uid = Column(String(40), unique=True, nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    severity = Column(String(20), default="Medium", nullable=False, index=True)
    status = Column(String(40), default="Open", nullable=False, index=True)
    affected_user = Column(String(150), nullable=True, index=True)
    affected_device = Column(String(100), nullable=True, index=True)
    source_ip = Column(String(64), nullable=True)
    detection_time = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    assigned_analyst_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    risk_score = Column(Float, default=50.0, nullable=False)
    is_compromise_confirmed = Column(Boolean, default=False, nullable=False)
    hindsight_retained = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    assigned_analyst = relationship("User", back_populates="assigned_incidents", foreign_keys=[assigned_analyst_id])
    event_links = relationship("IncidentEvent", back_populates="incident", cascade="all, delete-orphan")
    investigations = relationship("Investigation", back_populates="incident", cascade="all, delete-orphan")
    evidence_items = relationship("Evidence", back_populates="incident", cascade="all, delete-orphan")
    agent_runs = relationship("AgentRun", back_populates="incident", cascade="all, delete-orphan")
    memory_references = relationship("MemoryReference", back_populates="incident", cascade="all, delete-orphan")
    response_actions = relationship("ResponseAction", back_populates="incident", cascade="all, delete-orphan")
    approvals = relationship("Approval", back_populates="incident", cascade="all, delete-orphan")
    outcome = relationship("IncidentOutcome", back_populates="incident", uselist=False, cascade="all, delete-orphan")


class IncidentEvent(Base):
    __tablename__ = "incident_events"
    __table_args__ = (UniqueConstraint("incident_id", "event_id", name="uq_incident_event"),)

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("security_events.id", ondelete="CASCADE"), nullable=False, index=True)
    correlation_reason = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="event_links")
    event = relationship("SecurityEvent", back_populates="incident_links")


class Investigation(Base):
    __tablename__ = "investigations"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    investigator_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    summary = Column(Text, nullable=False)
    timeline_json = Column(JSON, default=list, nullable=False)
    suspicious_sequences = Column(JSON, default=list, nullable=False)
    missing_information = Column(JSON, default=list, nullable=False)
    threat_intel_json = Column(JSON, default=dict, nullable=False)
    analyst_notes = Column(JSON, default=list, nullable=False)
    ai_model_used = Column(String(100), default="deterministic-soc-engine", nullable=False)
    status = Column(String(40), default="Completed", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="investigations")
    investigator = relationship("User")


class Evidence(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("security_events.id", ondelete="SET NULL"), nullable=True)
    evidence_type = Column(String(64), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    indicator = Column(String(255), nullable=True)
    metadata_json = Column(JSON, default=dict, nullable=False)
    collected_by = Column(String(100), default="Detection Agent", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="evidence_items")


class AgentRun(Base):
    __tablename__ = "agent_runs"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True)
    agent_name = Column(String(80), nullable=False, index=True)
    stage = Column(String(80), nullable=False)
    status = Column(String(32), default="Completed", nullable=False)
    input_summary = Column(Text, nullable=True)
    output_summary = Column(Text, nullable=True)
    execution_ms = Column(Integer, default=0, nullable=False)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), default=utcnow, nullable=True)

    incident = relationship("Incident", back_populates="agent_runs")


class MemoryReference(Base):
    __tablename__ = "memory_references"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True)
    memory_uid = Column(String(100), nullable=False, index=True)
    category = Column(String(32), nullable=False, index=True)  # incident, context, action, outcome
    direction = Column(String(20), nullable=False, index=True)  # recalled, retained
    source_mode = Column(String(32), default="local_fallback", nullable=False)  # hindsight_live, local_fallback
    similarity_score = Column(Float, nullable=True)
    title = Column(String(255), nullable=False)
    summary = Column(Text, nullable=False)
    lesson_learned = Column(Text, nullable=True)
    matched_patterns = Column(JSON, default=list, nullable=False)
    verified_actions = Column(JSON, default=list, nullable=False)
    verified_outcome = Column(String(150), nullable=True)
    hindsight_bank_id = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="memory_references")


class ResponseAction(Base):
    __tablename__ = "response_actions"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    action_type = Column(String(64), nullable=False)
    description = Column(Text, nullable=False)
    rationale = Column(Text, nullable=False)
    priority = Column(String(20), default="High", nullable=False)
    business_impact = Column(String(255), nullable=False)
    requires_approval = Column(Boolean, default=True, nullable=False)
    status = Column(String(40), default="Pending Approval", nullable=False, index=True)
    recommended_by = Column(String(100), default="Response Agent", nullable=False)
    memory_influence = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="response_actions")
    approvals = relationship("Approval", back_populates="response_action", cascade="all, delete-orphan")


class Approval(Base):
    __tablename__ = "approvals"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    response_action_id = Column(Integer, ForeignKey("response_actions.id", ondelete="CASCADE"), nullable=False, index=True)
    requested_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewer_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    decision = Column(String(40), default="Pending", nullable=False, index=True)
    reason = Column(Text, nullable=True)
    business_risk_assessment = Column(Text, nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="approvals")
    response_action = relationship("ResponseAction", back_populates="approvals")
    requested_by = relationship("User", foreign_keys=[requested_by_id])
    reviewer = relationship("User", foreign_keys=[reviewer_id])


class IncidentOutcome(Base):
    __tablename__ = "incident_outcomes"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), unique=True, nullable=False)
    confirmed_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    outcome_label = Column(String(80), nullable=False)
    root_cause = Column(Text, nullable=False)
    lessons_learned = Column(Text, nullable=False)
    effectiveness_rating = Column(Integer, default=5, nullable=False)
    retained_to_memory = Column(Boolean, default=False, nullable=False)
    confirmed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="outcome")
    confirmed_by = relationship("User")


class AuditLog(Base):
    """Append-only application audit trail."""
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    actor_email = Column(String(255), nullable=True)
    actor_role = Column(String(32), nullable=True)
    action = Column(String(100), nullable=False, index=True)
    resource_type = Column(String(64), nullable=False, index=True)
    resource_id = Column(String(64), nullable=True)
    details = Column(JSON, default=dict, nullable=False)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    actor = relationship("User", back_populates="audit_logs")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(100), unique=True, nullable=False, index=True)
    value = Column(JSON, nullable=False)
    description = Column(String(255), nullable=True)
    updated_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


Index("ix_events_user_time", SecurityEvent.username, SecurityEvent.timestamp)
Index("ix_audit_created", AuditLog.created_at)
