import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Brain,
  Cpu,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { eventsApi, incidentsApi, systemApi } from '../../services/api';
import { KpiCard, SeverityBadge, StatusBadge } from '../../components/StatusBadges';

const SEV_COLORS = {
  Critical: '#f43f5e',
  High: '#fb923c',
  Medium: '#fbbf24',
  Low: '#34d399',
};

export default function AnalystDashboard() {
  const [overview, setOverview] = useState(null);
  const [events, setEvents] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([systemApi.overview(), eventsApi.list({ limit: 15 }), incidentsApi.list()])
      .then(([ov, ev, inc]) => {
        setOverview(ov);
        setEvents((ev.events || []).filter((e) => e.status !== 'Normal'));
        setIncidents(inc.incidents || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="soc-card p-8 text-center text-slate-400">Loading Analyst SOC Workspace...</div>;
  }

  const kpis = overview?.kpis || {};
  const sevData = overview?.severity_distribution || [];
  const agentRuns = overview?.recent_agent_runs || [];
  const memoryActivity = overview?.recent_memory_activity || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">SOC Security Analyst Workspace</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Triage suspicious telemetry, coordinate multi-agent investigations, and review Hindsight historical matches.
          </p>
        </div>
        <Link
          to="/analyst/events"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold self-start"
        >
          <Activity className="w-4 h-4" />
          Open Telemetry &amp; Simulator
        </Link>
      </div>

      {/* Analyst KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Security Events" value={kpis.total_events ?? 0} subtitle="Ingested telemetry records" icon={Activity} accent="blue" />
        <KpiCard title="Suspicious Events" value={kpis.suspicious_events ?? 0} subtitle="Flagged by Detection Agent" icon={AlertTriangle} accent="amber" />
        <KpiCard title="Critical Incidents" value={kpis.critical_incidents ?? 0} subtitle="High-priority triage" icon={ShieldAlert} accent="rose" />
        <KpiCard title="Open Investigations" value={kpis.open_investigations ?? 0} subtitle="Awaiting analyst review" icon={Search} accent="cyan" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Incident Severity Chart */}
        <div className="soc-card p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Incident Severity Distribution</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sevData}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1326',
                    borderColor: '#1e293b',
                    color: '#f1f5f9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {sevData.map((entry) => (
                    <Cell key={entry.name} fill={SEV_COLORS[entry.name] || '#38bdf8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="lg:col-span-2 soc-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
            <h2 className="text-sm font-semibold text-white">Recent Suspicious Alerts</h2>
            <Link to="/analyst/incidents" className="text-xs text-cyan-400 hover:underline">
              View All Incidents &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-800/70">
            {events.slice(0, 5).map((ev) => (
              <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-100">{ev.action}</div>
                  <div className="text-slate-400 mt-0.5">
                    {ev.username || 'N/A'} · <span className="font-mono">{ev.source_ip}</span> · {ev.location}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <SeverityBadge severity={ev.severity} />
                  <StatusBadge status={ev.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI Investigation & Hindsight Memory Activity */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="soc-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              AI Investigation Activity
            </h2>
            <span className="text-xs text-slate-400">{incidents.length} total cases</span>
          </div>
          <div className="space-y-2">
            {agentRuns.slice(0, 5).map((ar) => (
              <div key={ar.id} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs">
                <div className="flex justify-between font-medium">
                  <span className="text-cyan-300">{ar.agent_name}</span>
                  <span className="font-mono text-slate-400">{ar.execution_ms}ms</span>
                </div>
                <p className="text-slate-300 mt-1">{ar.output_summary}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="soc-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Brain className="w-4 h-4 text-cyan-400" />
              Hindsight Memory Retrieval Activity
            </h2>
            <Link to="/analyst/memory" className="text-xs text-cyan-400 hover:underline">
              Explore Memory &rarr;
            </Link>
          </div>
          <div className="space-y-2">
            {memoryActivity.slice(0, 5).map((m) => (
              <div key={m.id} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{m.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded uppercase text-[10px] font-semibold ${
                      m.direction === 'recalled'
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {m.direction}
                    {m.direction === 'recalled' && m.similarity_score != null
                      ? ` · ${Math.round(m.similarity_score * 100)}%`
                      : ''}
                  </span>
                </div>
                <div className="text-slate-400 mt-1 font-mono">
                  {m.memory_uid} · {m.category} · {m.source_mode}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
