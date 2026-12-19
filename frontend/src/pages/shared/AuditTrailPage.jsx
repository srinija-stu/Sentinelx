import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Lock, Search } from 'lucide-react';
import { reportsApi, systemApi } from '../../services/api';
import { RoleBadge } from '../../components/StatusBadges';

export default function AuditTrailPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await systemApi.auditLogs(actionFilter.trim() ? { action: actionFilter.trim() } : {});
      setLogs(data.logs || []);
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            Immutable Audit Trail
          </h1>
          <p className="text-sm text-slate-400 mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            Append-only application ledger recording logins, role changes, investigations, approvals, and memory retention.
          </p>
        </div>
        <a
          href={reportsApi.downloadCsvUrl('audit')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 self-start"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          Export CSV
        </a>
      </div>

      <div className="soc-card p-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g., LOGIN, APPROVAL, USER, MEMORY)..."
            className="soc-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="soc-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#080e1f] text-slate-400 uppercase">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Source IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading audit logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No audit entries found.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-200">{l.actor_email || 'system'}</div>
                      {l.actor_role && (
                        <div className="mt-0.5">
                          <RoleBadge role={l.actor_role} />
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-cyan-300 font-semibold">{l.action}</td>
                    <td className="py-2.5 px-4 text-slate-300">
                      {l.resource_type} {l.resource_id ? `(${l.resource_id})` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400 font-mono max-w-xs truncate">
                      {JSON.stringify(l.details)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">{l.ip_address}</td>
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
