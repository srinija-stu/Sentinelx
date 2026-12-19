import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { incidentsApi, systemApi } from '../../services/api';
import { KpiCard, SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function ManagerDashboard() {
  const [overview, setOverview] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([systemApi.overview(), incidentsApi.list()])
      .then(([ov, inc]) => {
        setOverview(ov);
        setIncidents(inc.incidents || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="soc-card p-8 text-center text-slate-400">Loading Security Manager Dashboard...</div>;
  }

  const kpis = overview?.kpis || {};
  const workload = overview?.analyst_workload || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Security Manager Governance Console</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Review AI investigation evidence, assess business risk, and approve or reject containment actions.
          </p>
        </div>
        <Link
          to="/manager/approvals"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold self-start"
        >
          <CheckCircle2 className="w-4 h-4" />
          Open Approval Centre ({kpis.pending_approvals ?? 0})
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Pending Approvals" value={kpis.pending_approvals ?? 0} subtitle="Awaiting decision" icon={Clock} accent="violet" />
        <KpiCard title="Critical Incidents" value={kpis.critical_incidents ?? 0} subtitle="Highest severity" icon={ShieldAlert} accent="rose" />
        <KpiCard title="High-Risk Incidents" value={kpis.high_risk_incidents ?? 0} subtitle="High + Critical" icon={AlertTriangle} accent="amber" />
        <KpiCard title="Approved Actions" value={kpis.approved_actions ?? 0} subtitle="Authorized responses" icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Rejected Actions" value={kpis.rejected_actions ?? 0} subtitle="Declined proposals" icon={XCircle} accent="blue" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Analyst Workload Chart */}
        <div className="soc-card p-5">
          <h2 className="text-sm font-semibold text-white mb-4">SOC Analyst Workload</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workload}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1326',
                    borderColor: '#1e293b',
                    color: '#f1f5f9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="open_count" name="Active Cases" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved_count" name="Resolved" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Investigation Reports */}
        <div className="lg:col-span-2 soc-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
            <h2 className="text-sm font-semibold text-white">Recent Investigation Reports</h2>
            <Link to="/manager/incidents" className="text-xs text-cyan-400 hover:underline">
              Review All Cases &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-800/70">
            {incidents.map((inc) => (
              <div key={inc.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <Link
                    to={`/manager/incidents/${inc.id}`}
                    className="font-semibold text-cyan-300 hover:underline"
                  >
                    {inc.incident_uid} — {inc.title}
                  </Link>
                  <div className="text-slate-400 mt-0.5">
                    Target: {inc.affected_user || 'N/A'} · Risk {inc.risk_score}/100 · Analyst:{' '}
                    {inc.assigned_analyst_name || 'Unassigned'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <SeverityBadge severity={inc.severity} />
                  <StatusBadge status={inc.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
