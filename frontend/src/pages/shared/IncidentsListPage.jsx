import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Play, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { incidentsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function IncidentsListPage({ title = 'Security Incidents', readOnly = false }) {
  const { user } = useAuth();
  const canInvestigate = !readOnly && ['admin', 'analyst', 'manager'].includes(user?.role);

  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [runningId, setRunningId] = useState(null);
  const [notice, setNotice] = useState('');

  const loadIncidents = useCallback(async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      if (search.trim()) params.search = search.trim();
      const data = await incidentsApi.list(params);
      setIncidents(data.incidents || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, search]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const handleInvestigate = async (id, uid) => {
    setRunningId(id);
    setNotice('');
    try {
      const res = await incidentsApi.investigate(id, true);
      setNotice(
        `Multi-agent investigation completed for ${uid}: ${res.orchestration.recalled_memories_count} Hindsight memory match(es), ${res.orchestration.actions_generated} response action(s) generated.`
      );
      await loadIncidents();
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Investigation failed.');
    } finally {
      setRunningId(null);
    }
  };

  const basePath = `/${user?.role || 'analyst'}/incidents`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-cyan-400" />
            {title}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Correlated security incidents, risk scores, Hindsight memory linkages, and investigation status.
          </p>
        </div>
        <button
          onClick={loadIncidents}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-sm text-cyan-200">
          {notice}
        </div>
      )}

      <div className="soc-card p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident UID, title, affected user, or IP..."
            className="soc-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="soc-input px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="Open">Open</option>
          <option value="Under Investigation">Under Investigation</option>
          <option value="Pending Approval">Pending Approval</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Resolved">Resolved</option>
          <option value="False Positive">False Positive</option>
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

      <div className="soc-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-[#080e1f]">
                <th className="py-3 px-4">Incident</th>
                <th className="py-3 px-4">Target Entity</th>
                <th className="py-3 px-4">Severity / Risk</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Hindsight</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading incidents...
                  </td>
                </tr>
              ) : incidents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No incidents found.
                  </td>
                </tr>
              ) : (
                incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link
                        to={`${basePath}/${inc.id}`}
                        className="font-semibold text-cyan-300 hover:text-cyan-200 hover:underline"
                      >
                        {inc.incident_uid}
                      </Link>
                      <div className="text-slate-100 font-medium mt-0.5">{inc.title}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {inc.events_count} correlated event(s) · Detected{' '}
                        {new Date(inc.detection_time).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-200">{inc.affected_user || 'N/A'}</div>
                      <div className="text-xs text-slate-400 font-mono">
                        {inc.affected_device || 'N/A'} · {inc.source_ip || 'N/A'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={inc.severity} />
                        <span className="text-xs font-mono text-slate-300">{inc.risk_score}/100</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={inc.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {inc.recalled_memories_count > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          <Brain className="w-3 h-3" />
                          {inc.recalled_memories_count} Recalled
                        </span>
                      ) : inc.hindsight_retained ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <Brain className="w-3 h-3" />
                          Lesson Retained
                        </span>
                      ) : (
                        <span className="text-slate-500">None yet</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                      {canInvestigate && inc.status !== 'Resolved' && (
                        <button
                          onClick={() => handleInvestigate(inc.id, inc.incident_uid)}
                          disabled={runningId === inc.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-medium"
                        >
                          <Play className="w-3 h-3" />
                          {runningId === inc.id ? 'Running...' : 'Investigate'}
                        </button>
                      )}
                      <Link
                        to={`${basePath}/${inc.id}`}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium"
                      >
                        Open Case
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
