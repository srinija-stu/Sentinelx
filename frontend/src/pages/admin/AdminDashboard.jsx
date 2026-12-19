import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { systemApi, usersApi } from '../../services/api';
import { KpiCard, RoleBadge, StatusBadge } from '../../components/StatusBadges';

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [agents, setAgents] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([systemApi.overview(), systemApi.agents(), usersApi.list()])
      .then(([ov, ag, us]) => {
        setOverview(ov);
        setAgents(ag.agents || []);
        setUsers(us.users || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="soc-card p-8 text-center text-slate-400">Loading Admin SOC Overview...</div>;
  }

  const kpis = overview?.kpis || {};
  const recentActivity = overview?.recent_system_activity || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Administrator Control Centre</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Platform governance, user access management, AI agent health, and system-wide audit activity.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Users" value={kpis.total_users ?? 0} subtitle={`${kpis.active_users ?? 0} active accounts`} icon={Users} accent="cyan" />
        <KpiCard title="Active Incidents" value={kpis.active_incidents ?? 0} subtitle={`${kpis.critical_incidents ?? 0} critical severity`} icon={ShieldAlert} accent="rose" />
        <KpiCard title="Resolved Incidents" value={kpis.resolved_incidents ?? 0} subtitle="Closed & verified cases" icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Active AI Agents" value={kpis.active_ai_agents ?? 6} subtitle="All 6 agents operational" icon={Cpu} accent="blue" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* User Management Quick Table */}
        <div className="lg:col-span-2 soc-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
            <h2 className="text-sm font-semibold text-white">User Accounts</h2>
            <Link to="/admin/users" className="text-xs text-cyan-400 hover:underline">
              Manage Users &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Department</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.slice(0, 6).map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-100">{u.full_name}</div>
                      <div className="text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">{u.department}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          u.is_active
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Agent Status */}
        <div className="soc-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">AI Agent Status</h2>
            <Link to="/admin/agents" className="text-xs text-cyan-400 hover:underline">
              Details &rarr;
            </Link>
          </div>
          <div className="space-y-2">
            {agents.map((ag) => (
              <div key={ag.name} className="p-2.5 rounded-lg bg-[#080e1f] border border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-slate-100">{ag.name}</div>
                  <div className="text-slate-400">{ag.total_runs} runs · avg {ag.avg_execution_ms}ms</div>
                </div>
                <StatusBadge status={ag.status} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent System Activity */}
      <div className="soc-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#080e1f]">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Recent System Activity
          </h2>
          <Link to="/admin/audit" className="text-xs text-cyan-400 hover:underline">
            Full Audit Log &rarr;
          </Link>
        </div>
        <div className="divide-y divide-slate-800/70">
          {recentActivity.map((act) => (
            <div key={act.id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-mono text-cyan-300 font-semibold">{act.action}</span>
                <span className="text-slate-300">
                  by {act.actor_email || 'system'} ({act.actor_role || 'system'})
                </span>
                <span className="text-slate-500">
                  [{act.resource_type}:{act.resource_id}]
                </span>
              </div>
              <span className="font-mono text-slate-400">
                {new Date(act.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
