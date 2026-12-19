import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  FileSearch,
  MessageSquarePlus,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import { incidentsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'ai_investigation', label: 'AI Investigation' },
  { id: 'hindsight', label: 'Hindsight Memory' },
  { id: 'recommendations', label: 'Recommended Actions' },
  { id: 'approvals', label: 'Approval History' },
];

export default function IncidentDetailPage({ readOnly = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [outcomeModal, setOutcomeModal] = useState(false);
  const [outcomeForm, setOutcomeForm] = useState({
    outcome_label: 'Confirmed Compromise',
    root_cause: '',
    lessons_learned: '',
    effectiveness_rating: 5,
    retain_to_hindsight: true,
  });

  const canInvestigate = !readOnly && ['admin', 'analyst', 'manager'].includes(user?.role);
  const canConfirmOutcome = !readOnly && ['admin', 'manager'].includes(user?.role);

  const loadIncident = useCallback(async () => {
    try {
      const data = await incidentsApi.get(id);
      setIncident(data.incident);
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to load incident.' });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadIncident();
  }, [loadIncident]);

  const handleRunOrchestrator = async () => {
    setRunningPipeline(true);
    setFeedback(null);
    try {
      const res = await incidentsApi.investigate(id, true);
      setIncident(res.incident);
      setFeedback({
        type: 'success',
        text: `Multi-agent investigation completed (${res.orchestration.recalled_memories_count} Hindsight memories recalled, ${res.orchestration.actions_generated} actions recommended).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Orchestrator failed.' });
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setNoteSaving(true);
    try {
      await incidentsApi.addNote(id, noteText.trim());
      setNoteText('');
      await loadIncident();
      setFeedback({ type: 'success', text: 'Investigation note recorded.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to add note.' });
    } finally {
      setNoteSaving(false);
    }
  };

  const handleConfirmOutcome = async (e) => {
    e.preventDefault();
    setRunningPipeline(true);
    try {
      const res = await incidentsApi.confirmOutcome(id, outcomeForm);
      setIncident(res.incident);
      setOutcomeModal(false);
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to confirm outcome.' });
    } finally {
      setRunningPipeline(false);
    }
  };

  if (loading) {
    return <div className="soc-card p-8 text-center text-slate-400">Loading incident case file...</div>;
  }

  if (!incident) {
    return <div className="soc-card p-8 text-center text-rose-300">Incident not found.</div>;
  }

  const inv = incident.investigation;
  const recalledMemories = (incident.memory_references || []).filter((m) => m.direction === 'recalled');
  const retainedMemories = (incident.memory_references || []).filter((m) => m.direction === 'retained');
  const currentPatterns = Array.from(new Set((incident.events || []).map((e) => e.event_type)));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-300 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Incidents
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm px-2.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300">
              {incident.incident_uid}
            </span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <span className="text-xs font-mono text-slate-400">Risk: {incident.risk_score}/100</span>
          </div>
          <h1 className="text-xl font-bold text-white mt-2">{incident.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canInvestigate && (
            <button
              onClick={handleRunOrchestrator}
              disabled={runningPipeline}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              {runningPipeline ? 'Running Agents...' : inv ? 'Re-run Multi-Agent Pipeline' : 'Run Multi-Agent Investigation'}
            </button>
          )}
          {canConfirmOutcome && !incident.outcome && (
            <button
              onClick={() => setOutcomeModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirm Outcome &amp; Retain Memory
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-800 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === t.id
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
            {t.id === 'hindsight' && recalledMemories.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px]">
                {recalledMemories.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="soc-card p-5 space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Incident Summary
              </h2>
              <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                {incident.description || 'No description provided.'}
              </p>
              <div className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400">Affected User</span>
                  <div className="text-slate-100 font-medium mt-0.5">{incident.affected_user || 'N/A'}</div>
                </div>
                <div>
                  <span className="text-slate-400">Affected Device</span>
                  <div className="text-slate-100 font-mono mt-0.5">{incident.affected_device || 'N/A'}</div>
                </div>
                <div>
                  <span className="text-slate-400">Source IP</span>
                  <div className="text-slate-100 font-mono mt-0.5">{incident.source_ip || 'N/A'}</div>
                </div>
              </div>
            </div>

            {incident.outcome && (
              <div className="soc-card p-5 border-emerald-500/30 bg-emerald-500/5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-emerald-300">
                    Confirmed Incident Outcome: {incident.outcome.outcome_label}
                  </h3>
                  {incident.outcome.retained_to_memory && (
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
                      Retained in Hindsight
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300">
                  <strong>Root Cause:</strong> {incident.outcome.root_cause}
                </p>
                <p className="text-xs text-slate-300">
                  <strong>Lessons Learned:</strong> {incident.outcome.lessons_learned}
                </p>
              </div>
            )}

            {/* Analyst Notes */}
            <div className="soc-card p-5 space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Analyst Investigation Notes
              </h3>
              <div className="space-y-2">
                {(inv?.analyst_notes || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No investigation notes recorded yet.</p>
                ) : (
                  inv.analyst_notes.map((n, i) => (
                    <div key={i} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="font-semibold text-cyan-300">
                          {n.author} ({n.role})
                        </span>
                        <span>{new Date(n.created_at).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 text-slate-200">{n.note}</p>
                    </div>
                  ))
                )}
              </div>

              {canInvestigate && (
                <form onSubmit={handleAddNote} className="flex gap-2 pt-2">
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add analyst observation or verification note..."
                    className="soc-input flex-1 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={noteSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Add Note
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Right Metadata */}
          <div className="space-y-4">
            <div className="soc-card p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Case Telemetry
              </h3>
              <div className="flex justify-between">
                <span className="text-slate-400">Assigned Analyst</span>
                <span className="text-slate-200">{incident.assigned_analyst_name || 'Unassigned'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Correlated Events</span>
                <span className="text-slate-200">{incident.events?.length || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Recalled Memories</span>
                <span className="text-cyan-300 font-semibold">{recalledMemories.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Pending Approvals</span>
                <span className="text-violet-300 font-semibold">{incident.pending_approvals_count}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Detected At</span>
                <span className="text-slate-200">{new Date(incident.detection_time).toLocaleString()}</span>
              </div>
            </div>

            <div className="soc-card p-5 space-y-2.5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-cyan-400" />
                Agent Execution Log
              </h3>
              {(incident.agent_runs || []).slice(-6).map((ar) => (
                <div key={ar.id} className="p-2.5 rounded-lg bg-[#080e1f] border border-slate-800 text-xs">
                  <div className="flex items-center justify-between font-medium text-slate-200">
                    <span>{ar.agent_name}</span>
                    <span className="text-[11px] font-mono text-emerald-400">{ar.execution_ms}ms</span>
                  </div>
                  <p className="text-slate-400 mt-0.5">{ar.output_summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: EVIDENCE */}
      {activeTab === 'evidence' && (
        <div className="soc-card p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-cyan-400" />
            Collected Forensic Evidence ({incident.evidence?.length || 0})
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {(incident.evidence || []).map((ev) => (
              <div key={ev.id} className="p-4 rounded-lg bg-[#080e1f] border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                    {ev.evidence_type}
                  </span>
                  <span className="text-[11px] text-slate-400">{ev.collected_by}</span>
                </div>
                <div className="font-medium text-sm text-slate-100">{ev.title}</div>
                <p className="text-xs text-slate-300">{ev.description}</p>
                {ev.indicator && (
                  <div className="text-xs font-mono text-cyan-300 pt-1">Indicator: {ev.indicator}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: TIMELINE */}
      {activeTab === 'timeline' && (
        <div className="soc-card p-5 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            Chronological Event Timeline
          </h2>
          <div className="relative pl-6 border-l border-slate-700 space-y-4">
            {(inv?.timeline || incident.events || []).map((item, idx) => (
              <div key={idx} className="relative">
                <span className="absolute -left-[29px] top-1.5 w-3 h-3 rounded-full bg-cyan-400 border-2 border-[#050914]" />
                <div className="p-3.5 rounded-lg bg-[#080e1f] border border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-cyan-300">
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                        {item.source} · {item.event_type}
                      </span>
                      <SeverityBadge severity={item.severity} />
                    </div>
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-white">{item.action}</div>
                  <div className="mt-1 text-xs text-slate-400">
                    User: {item.username || 'N/A'} | IP: {item.source_ip || 'N/A'} ({item.location || 'Unknown'}) | Resource: {item.resource || 'N/A'}
                  </div>
                  {(item.reason || item.detection_reason) && (
                    <p className="mt-1.5 text-xs text-slate-300">{item.reason || item.detection_reason}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: AI INVESTIGATION */}
      {activeTab === 'ai_investigation' && (
        <div className="space-y-4">
          {!inv ? (
            <div className="soc-card p-8 text-center text-slate-400">
              AI Investigation has not been executed yet. Click &quot;Run Multi-Agent Investigation&quot; above.
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-4">
              <div className="soc-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    AI Investigation Synthesis
                  </h3>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {inv.ai_model_used}
                  </span>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{inv.summary}</p>

                <div className="pt-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Suspicious Behavioral Sequences
                  </h4>
                  <ul className="space-y-1.5 text-xs text-amber-200">
                    {(inv.suspicious_sequences || []).map((s, i) => (
                      <li key={i} className="p-2 rounded bg-amber-500/10 border border-amber-500/30">
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Information Gaps &amp; Follow-up Needed
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                    {(inv.missing_information || []).map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="soc-card p-5 space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-400" />
                  Threat Intelligence &amp; MITRE ATT&amp;CK
                </h3>
                <div className="p-2.5 rounded bg-slate-900 border border-slate-800 text-[11px] text-amber-300">
                  {inv.threat_intel?.disclaimer || 'Simulated Threat Intelligence feed (MVP).'}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase mb-1.5">
                    Mapped MITRE ATT&amp;CK Techniques
                  </h4>
                  <div className="space-y-1.5">
                    {(inv.threat_intel?.mitre_attack || []).map((t) => (
                      <div key={t.technique_id} className="p-2.5 rounded bg-[#080e1f] border border-slate-800 text-xs">
                        <div className="font-semibold text-cyan-300">
                          {t.technique_id}: {t.name} ({t.tactic})
                        </div>
                        <p className="text-slate-400 mt-0.5">{t.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase mb-1.5">
                    IP Reputation Indicators
                  </h4>
                  <div className="space-y-1.5">
                    {(inv.threat_intel?.ip_reputation || []).map((ip, idx) => (
                      <div key={idx} className="p-2 rounded bg-[#080e1f] border border-slate-800 text-xs flex justify-between">
                        <span className="font-mono text-slate-200">{ip.ip}</span>
                        <span className={ip.reputation === 'Malicious' ? 'text-rose-400 font-semibold' : 'text-slate-400'}>
                          {ip.reputation} ({ip.category})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: HINDSIGHT MEMORY COMPARISON */}
      {activeTab === 'hindsight' && (
        <div className="space-y-4">
          <div className="soc-card p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Brain className="w-4 h-4 text-cyan-400" />
              Hindsight Experiential Memory Comparison
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Compares the active incident against verified historical incidents retrieved by the Hindsight Memory Agent.
            </p>

            {recalledMemories.length === 0 && retainedMemories.length === 0 ? (
              <div className="mt-4 p-6 rounded-lg bg-[#080e1f] border border-slate-800 text-center text-sm text-slate-400">
                No historical memories linked yet. Run the Multi-Agent Investigation or confirm an outcome.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {recalledMemories.map((mem) => (
                  <div key={mem.id} className="p-4 rounded-xl bg-[#080e1f] border border-cyan-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono text-cyan-300">{mem.memory_uid}</span>
                        <h3 className="text-base font-semibold text-white">{mem.title}</h3>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
                          Similarity: {Math.round((mem.similarity_score || 0) * 100)}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                          Mode: {mem.source_mode}
                        </span>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3 rounded-lg bg-[#0b1326] border border-slate-800 space-y-1.5">
                        <div className="font-semibold text-slate-300 uppercase">Current Incident Context</div>
                        <p className="text-slate-200">{incident.title}</p>
                        <div className="text-slate-400">
                          Observed Patterns: <span className="font-mono text-cyan-300">{currentPatterns.join(', ')}</span>
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-[#0b1326] border border-slate-800 space-y-1.5">
                        <div className="font-semibold text-slate-300 uppercase">Retrieved Historical Experience</div>
                        <p className="text-slate-200">{mem.summary}</p>
                        <div className="text-slate-400">
                          Historical Patterns:{' '}
                          <span className="font-mono text-emerald-300">
                            {(mem.matched_patterns || []).join(', ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 font-semibold">Previous Verified Actions:</span>
                        <ul className="mt-1 list-disc pl-4 text-slate-200">
                          {(mem.verified_actions || []).map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <span className="text-slate-400 font-semibold">Verified Outcome &amp; Lesson Learned:</span>
                        <p className="mt-1 text-emerald-300 font-medium">{mem.verified_outcome}</p>
                        <p className="mt-1 text-slate-300">{mem.lesson_learned}</p>
                      </div>
                    </div>
                  </div>
                ))}

                {retainedMemories.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Memories Retained From This Confirmed Incident ({retainedMemories.length})
                    </h4>
                    <div className="grid md:grid-cols-2 gap-3">
                      {retainedMemories.map((rm) => (
                        <div key={rm.id} className="p-3 rounded-lg bg-[#080e1f] border border-emerald-500/30 text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="font-mono text-emerald-300">{rm.memory_uid}</span>
                            <span className="uppercase text-slate-400">{rm.category}</span>
                          </div>
                          <div className="font-semibold text-white">{rm.title}</div>
                          <p className="text-slate-300">{rm.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: RECOMMENDED ACTIONS */}
      {activeTab === 'recommendations' && (
        <div className="soc-card p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Response Agent Recommendations ({incident.response_actions?.length || 0})
          </h2>
          <div className="space-y-3">
            {(incident.response_actions || []).map((ra) => (
              <div key={ra.id} className="p-4 rounded-lg bg-[#080e1f] border border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-white">{ra.title}</div>
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={ra.priority} />
                    <StatusBadge status={ra.status} />
                  </div>
                </div>
                <p className="text-xs text-slate-300">{ra.description}</p>
                <div className="grid md:grid-cols-2 gap-2 text-xs text-slate-400 pt-1">
                  <div><strong>Rationale:</strong> {ra.rationale}</div>
                  <div><strong>Business Impact:</strong> {ra.business_impact}</div>
                </div>
                {ra.memory_influence && (
                  <div className="p-2 rounded bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-200">
                    <strong>Hindsight Influence:</strong> {ra.memory_influence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: APPROVAL HISTORY */}
      {activeTab === 'approvals' && (
        <div className="soc-card p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Manager Approval Decisions ({incident.approvals?.length || 0})
          </h2>
          {(incident.approvals || []).length === 0 ? (
            <p className="text-sm text-slate-400">No approval requests generated for this incident.</p>
          ) : (
            <div className="space-y-2.5">
              {incident.approvals.map((ap) => (
                <div key={ap.id} className="p-4 rounded-lg bg-[#080e1f] border border-slate-800 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white">{ap.response_action_title}</span>
                    <StatusBadge status={ap.decision} />
                  </div>
                  {ap.reviewer_name && (
                    <div className="text-slate-400">
                      Reviewed by <strong className="text-slate-200">{ap.reviewer_name}</strong> on{' '}
                      {new Date(ap.decided_at).toLocaleString()}
                    </div>
                  )}
                  {ap.reason && <p className="text-slate-200">Reason: {ap.reason}</p>}
                  {ap.business_risk_assessment && (
                    <p className="text-slate-400">Business Risk: {ap.business_risk_assessment}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirm Outcome Modal */}
      {outcomeModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="soc-card w-full max-w-lg p-6">
            <h3 className="text-lg font-semibold text-white">Confirm Incident Outcome</h3>
            <p className="text-xs text-slate-400 mt-1">
              Confirmed outcomes become trusted lessons retained in Hindsight memory for future investigations.
            </p>
            <form onSubmit={handleConfirmOutcome} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Outcome Classification</label>
                <select
                  value={outcomeForm.outcome_label}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, outcome_label: e.target.value })}
                  className="soc-input w-full px-3 py-2 text-sm"
                >
                  <option value="Confirmed Compromise">Confirmed Compromise</option>
                  <option value="Contained Threat">Contained Threat</option>
                  <option value="False Positive">False Positive</option>
                  <option value="Benign Anomaly">Benign Anomaly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Root Cause Summary</label>
                <textarea
                  rows={2}
                  required
                  value={outcomeForm.root_cause}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, root_cause: e.target.value })}
                  placeholder="Describe verified root cause..."
                  className="soc-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Reusable Lessons Learned</label>
                <textarea
                  rows={3}
                  required
                  value={outcomeForm.lessons_learned}
                  onChange={(e) => setOutcomeForm({ ...outcomeForm, lessons_learned: e.target.value })}
                  placeholder="What should SentinelX remember when a similar pattern appears again?"
                  className="soc-input w-full px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={outcomeForm.retain_to_hindsight}
                  onChange={(e) =>
                    setOutcomeForm({ ...outcomeForm, retain_to_hindsight: e.target.checked })
                  }
                />
                Retain confirmed outcome &amp; verified actions into Hindsight Memory
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOutcomeModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={runningPipeline}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
                >
                  Confirm &amp; Close Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
