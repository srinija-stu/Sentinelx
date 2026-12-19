import React from 'react';

const SEVERITY_STYLES = {
  Critical: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  High: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Low: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
};

const STATUS_STYLES = {
  Normal: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  Suspicious: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Open: 'bg-blue-500/15 text-blue-300 border-blue-500/40',
  'Under Investigation': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  'Pending Approval': 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  Pending: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
  Confirmed: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  'Approved (Simulated Execution)': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  'More Investigation Requested': 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  'False Positive': 'bg-slate-600/30 text-slate-300 border-slate-500/40',
  Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Operational: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
};

export function SeverityBadge({ severity }) {
  const cls = SEVERITY_STYLES[severity] || SEVERITY_STYLES.Medium;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${cls}`}>
      {severity || 'Unknown'}
    </span>
  );
}

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${cls}`}>
      {status || 'Unknown'}
    </span>
  );
}

export function RoleBadge({ role }) {
  const styles = {
    admin: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    analyst: 'bg-blue-500/15 text-blue-300 border-blue-500/40',
    manager: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    auditor: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wider border ${
        styles[role] || 'bg-slate-700/40 text-slate-300 border-slate-600'
      }`}
    >
      {role}
    </span>
  );
}

export function KpiCard({ title, value, subtitle, icon: Icon, accent = 'cyan' }) {
  const accentMap = {
    cyan: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    blue: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    rose: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    violet: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
  };
  return (
    <div className="soc-card p-4 flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
        <p className="mt-1.5 text-2xl font-bold text-slate-100 tabular-nums">{value}</p>
        {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {Icon && (
        <div className={`p-2.5 rounded-lg border ${accentMap[accent] || accentMap.cyan}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </div>
  );
}
