import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, CheckCircle2, FileText, Lock, ShieldAlert } from 'lucide-react';
import { approvalsApi, incidentsApi, systemApi } from '../../services/api';
import { KpiCard, SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function AuditorDashboard() {
  const [overview, setOverview] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([systemApi.overview(), incidentsApi.list(), approvalsApi.list()])
      .then(([ov, inc, app]) => {
        setOverview(ov);
        setIncidents(inc.incidents || []);
        setApprovals(app.approvals || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="soc-card p-8 text-center text-slate-400">Loading Auditor Compliance Dashboard...</div>;
  }

  const kpis = overview?.kpis || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Security Auditor Compliance Workspace</h1>
          <p className="text-sm text-slate-400 mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            Read-only access to incident history, investigation reports, manager approvals, memory history, and audit trails.
          </p>
        </div>
        <Link
          to="/auditor/compliance"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold self-start"
        >
          Compliance Reports &rarr;
        </Link>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Incidents" value={kpis.total_incidents ?? 0} subtitle={`${kpis.resolved_incidents ?? 0} closed`} icon={ShieldAlert} accent="blue" />
        <KpiCard title="Approved Actions" value={kpis.approved_actions ?? 0} subtitle={`${kpis.rejected_actions ?? 0} rejected`} icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Retained Memories" value={kpis.retained_memories ?? 0} subtitle="Verified lessons stored" icon={Brain} accent="cyan" />
        <KpiCard title="Audit Trail Events" value={overview?.recent_system_activity?.length ?? 0} subtitle="Immutable log active" icon={FileText} accent="amber" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="soc-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
            <h2 className="text-sm font-semibold text-white">Incident History</h2>
            <Link to="/auditor/incidents" className="text-xs text-cyan-400 hover:underline">
              View All &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-800/70">
            {incidents.map((inc) => (
              <div key={inc.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <Link to={`/auditor/incidents/${inc.id}`} className="font-semibold text-cyan-300 hover:underline">
                    {inc.incident_uid} — {inc.title}
                  </Link>
                  <div className="text-slate-400 mt-0.5">
                    Target: {inc.affected_user || 'N/A'} · Retained: {inc.hindsight_retained ? 'Yes' : 'No'}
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

        <div className="soc-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
            <h2 className="text-sm font-semibold text-white">Recent Approval Decisions</h2>
            <Link to="/auditor/approvals" className="text-xs text-cyan-400 hover:underline">
              Full History &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-800/70">
            {approvals.slice(0, 6).map((ap) => (
              <div key={ap.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-100">{ap.action_title}</div>
                  <div className="text-slate-400 mt-0.5">
                    {ap.incident_uid} · {ap.reviewer_name ? `Reviewed by ${ap.reviewer_name}` : 'Pending Review'}
                  </div>
                </div>
                <StatusBadge status={ap.decision} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
