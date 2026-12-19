import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Play,
  Plus,
  RefreshCw,
  Search,
  Zap,
} from 'lucide-react';
import { eventsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function SecurityEventsPage({ liveMode = false, readOnly = false }) {
  const { user } = useAuth();
  const canMutate = !readOnly && (user?.role === 'admin' || user?.role === 'analyst');

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(liveMode);

  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simScenario, setSimScenario] = useState('account_compromise_chain');
  const [simUser, setSimUser] = useState('jordan.taylor@corp.local');
  const [simIp, setSimIp] = useState('185.220.101.44');
  const [simLocation, setSimLocation] = useState('Moscow, RU');
  const [simLoading, setSimLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    source: 'IAM',
    event_type: 'failed_login',
    username: 'elena.rostova@corp.local',
    source_ip: '45.155.205.91',
    location: 'Bucharest, RO',
    device_id: 'LAP-FIN-201',
    resource: 'sso-portal',
    action: 'Password Verification Failed',
  });

  const loadEvents = useCallback(async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      if (search.trim()) params.search = search.trim();
      const data = await eventsApi.list(params);
      setEvents(data.events || []);
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to load security events.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, search]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(loadEvents, 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadEvents]);

  const handleSimulate = async (e) => {
    e.preventDefault();
    setSimLoading(true);
    setFeedback(null);
    try {
      const res = await eventsApi.simulate({
        scenario: simScenario,
        target_user: simUser,
        source_ip: simIp,
        location: simLocation,
        auto_investigate: true,
      });
      setFeedback({
        type: 'success',
        text: `${res.message}${res.incident ? ` Correlated into ${res.incident.incident_uid} (${res.incident.status}).` : ''}`,
      });
      setSimModalOpen(false);
      await loadEvents();
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Simulation failed.' });
    } finally {
      setSimLoading(false);
    }
  };

  const handleCreateCustom = async (e) => {
    e.preventDefault();
    setSimLoading(true);
    setFeedback(null);
    try {
      const res = await eventsApi.create(customForm);
      setFeedback({
        type: 'success',
        text: `${res.message}${res.correlated_incident_uid ? ` Linked to ${res.correlated_incident_uid}.` : ''}`,
      });
      setCustomModalOpen(false);
      await loadEvents();
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to ingest event.' });
    } finally {
      setSimLoading(false);
    }
  };

  const incidentLinkPrefix = `/${user?.role || 'analyst'}/incidents`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            {liveMode ? 'Live Telemetry Monitoring' : 'Security Events Telemetry'}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Simulated SIEM logs evaluated by the Python Detection Agent with rule transparency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {liveMode && (
            <button
              onClick={() => setAutoRefresh((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                autoRefresh
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {autoRefresh ? 'Polling Active (10s)' : 'Polling Paused'}
            </button>
          )}
          <button
            onClick={loadEvents}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {canMutate && (
            <>
              <button
                onClick={() => setCustomModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                Ingest Event
              </button>
              <button
                onClick={() => setSimModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
              >
                <Zap className="w-3.5 h-3.5" />
                Simulate Attack Chain
              </button>
            </>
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

      {/* Filters */}
      <div className="soc-card p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, IP, resource, action, or event UID..."
            className="soc-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="soc-input px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="Normal">Normal</option>
          <option value="Suspicious">Suspicious</option>
          <option value="Under Investigation">Under Investigation</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Resolved">Resolved</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="soc-input px-3 py-2 text-sm"
        >
          <option value="">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
      </div>

      {/* Events Table */}
      <div className="soc-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-[#080e1f]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">User / Device</th>
                <th className="py-3 px-4">Source IP / Location</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading telemetry events...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No security events match your filter criteria.
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const isOpen = expandedId === ev.id;
                  return (
                    <React.Fragment key={ev.id}>
                      <tr className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 text-xs font-mono text-slate-400 whitespace-nowrap">
                          {new Date(ev.timestamp).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-100">{ev.action}</div>
                          <div className="text-xs text-slate-400 font-mono">
                            {ev.event_uid} · {ev.source} · {ev.event_type}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-200">{ev.username || 'N/A'}</div>
                          <div className="text-xs text-slate-400 font-mono">{ev.device_id || 'N/A'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs text-slate-200">{ev.source_ip || 'N/A'}</div>
                          <div className="text-xs text-slate-400">{ev.location || 'Unknown'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <SeverityBadge severity={ev.severity} />
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={ev.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setExpandedId(isOpen ? null : ev.id)}
                            className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
                          >
                            {isOpen ? 'Hide' : 'Why Flagged'}
                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#070c1a]">
                          <td colSpan={7} className="p-4 text-xs space-y-2 border-t border-slate-800/60">
                            <div className="grid md:grid-cols-2 gap-3">
                              <div>
                                <span className="text-slate-400 font-semibold uppercase tracking-wider">
                                  Detection Reasoning:
                                </span>
                                <p className="mt-1 text-slate-200">{ev.detection_reason}</p>
                              </div>
                              <div>
                                <span className="text-slate-400 font-semibold uppercase tracking-wider">
                                  Resource &amp; Risk Score:
                                </span>
                                <p className="mt-1 text-slate-200 font-mono">
                                  Resource: {ev.resource || 'N/A'} | Risk Score: {ev.risk_score}/100
                                </p>
                                {ev.matched_rules?.length > 0 && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {ev.matched_rules.map((r) => (
                                      <span
                                        key={r.rule_id}
                                        className="px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 font-mono"
                                      >
                                        {r.rule_id}: {r.name}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {ev.incident_ids?.length > 0 && (
                                  <div className="mt-2">
                                    <Link
                                      to={`${incidentLinkPrefix}/${ev.incident_ids[0]}`}
                                      className="text-cyan-400 hover:underline font-medium"
                                    >
                                      View Correlated Incident #{ev.incident_ids[0]} &rarr;
                                    </Link>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Simulate Modal */}
      {simModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="soc-card w-full max-w-lg p-6">
            <h3 className="text-lg font-semibold text-white">Simulate Cybersecurity Attack Chain</h3>
            <p className="text-xs text-slate-400 mt-1">
              Generates correlated simulated logs, runs Detection Agent, and optionally triggers the full Multi-Agent Orchestrator + Hindsight Recall.
            </p>
            <form onSubmit={handleSimulate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Scenario Template</label>
                <select
                  value={simScenario}
                  onChange={(e) => setSimScenario(e.target.value)}
                  className="soc-input w-full px-3 py-2 text-sm"
                >
                  <option value="account_compromise_chain">
                    Account Compromise (Failed Logins + Anomalous Login + Vault Access)
                  </option>
                  <option value="exfiltration_chain">
                    Insider / Compromised CI Exfiltration (Priv Esc + Bulk Staging + Outbound)
                  </option>
                  <option value="baseline_normal">Routine Normal Login (Baseline)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Target Account</label>
                  <input
                    type="text"
                    value={simUser}
                    onChange={(e) => setSimUser(e.target.value)}
                    className="soc-input w-full px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Source IP</label>
                  <input
                    type="text"
                    value={simIp}
                    onChange={(e) => setSimIp(e.target.value)}
                    className="soc-input w-full px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Location</label>
                <input
                  type="text"
                  value={simLocation}
                  onChange={(e) => setSimLocation(e.target.value)}
                  className="soc-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSimModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={simLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5" />
                  {simLoading ? 'Running Simulation...' : 'Launch Simulation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Event Modal */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="soc-card w-full max-w-lg p-6">
            <h3 className="text-lg font-semibold text-white">Ingest Single Security Event</h3>
            <form onSubmit={handleCreateCustom} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Source</label>
                  <select
                    value={customForm.source}
                    onChange={(e) => setCustomForm({ ...customForm, source: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  >
                    <option value="IAM">IAM</option>
                    <option value="EDR">EDR</option>
                    <option value="CloudTrail">CloudTrail</option>
                    <option value="Firewall">Firewall</option>
                    <option value="DLP">DLP</option>
                    <option value="VPN">VPN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Event Type</label>
                  <select
                    value={customForm.event_type}
                    onChange={(e) => setCustomForm({ ...customForm, event_type: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  >
                    <option value="failed_login">failed_login</option>
                    <option value="unusual_login">unusual_login</option>
                    <option value="successful_login">successful_login</option>
                    <option value="resource_access">resource_access</option>
                    <option value="privilege_escalation">privilege_escalation</option>
                    <option value="file_activity">file_activity</option>
                    <option value="outbound_traffic">outbound_traffic</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Username</label>
                  <input
                    value={customForm.username}
                    onChange={(e) => setCustomForm({ ...customForm, username: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Source IP</label>
                  <input
                    value={customForm.source_ip}
                    onChange={(e) => setCustomForm({ ...customForm, source_ip: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Location</label>
                  <input
                    value={customForm.location}
                    onChange={(e) => setCustomForm({ ...customForm, location: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Resource</label>
                  <input
                    value={customForm.resource}
                    onChange={(e) => setCustomForm({ ...customForm, resource: e.target.value })}
                    className="soc-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Action Description</label>
                <input
                  value={customForm.action}
                  onChange={(e) => setCustomForm({ ...customForm, action: e.target.value })}
                  className="soc-input w-full px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={simLoading}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                >
                  Ingest &amp; Evaluate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
