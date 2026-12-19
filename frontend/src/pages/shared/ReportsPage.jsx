import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileBarChart } from 'lucide-react';
import { reportsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function ReportsPage({ mode = 'general' }) {
  const [incidentRows, setIncidentRows] = useState([]);
  const [controls, setControls] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([reportsApi.incidents(), reportsApi.compliance()])
      .then(([incRes, compRes]) => {
        setIncidentRows(incRes.records || []);
        setControls(compRes.controls || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileBarChart className="w-5 h-5 text-cyan-400" />
            {mode === 'compliance' ? 'Compliance & Governance Reports' : 'SOC Incident & Audit Reports'}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Live governance controls and exportable CSV reports for incidents and audit trails.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={reportsApi.downloadCsvUrl('incidents')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Export Incidents CSV
          </a>
          <a
            href={reportsApi.downloadCsvUrl('audit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Export Audit CSV
          </a>
        </div>
      </div>

      {/* Compliance Controls */}
      <div className="grid md:grid-cols-2 gap-4">
        {controls.map((c) => (
          <div key={c.control_id} className="soc-card p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-cyan-300">{c.control_id}</span>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3" />
                {c.status}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-white">{c.name}</h3>
            <p className="text-xs text-slate-400">{c.description}</p>
            <div className="text-xs font-mono text-slate-200 pt-1">{c.metric}</div>
          </div>
        ))}
      </div>

      {/* Incident Report Preview Table */}
      <div className="soc-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 bg-[#080e1f]">
          <h2 className="text-sm font-semibold text-white">Incident Summary Report ({incidentRows.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase">
                <th className="py-2.5 px-4">UID</th>
                <th className="py-2.5 px-4">Title</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Affected User</th>
                <th className="py-2.5 px-4">Outcome</th>
                <th className="py-2.5 px-4">Hindsight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    Generating report...
                  </td>
                </tr>
              ) : (
                incidentRows.map((row) => (
                  <tr key={row.incident_uid} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-mono text-cyan-300">{row.incident_uid}</td>
                    <td className="py-2.5 px-4 text-slate-100 font-medium">{row.title}</td>
                    <td className="py-2.5 px-4">
                      <SeverityBadge severity={row.severity} />
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-2.5 px-4 text-slate-300">{row.affected_user || 'N/A'}</td>
                    <td className="py-2.5 px-4 text-slate-300">{row.outcome_label}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {row.hindsight_retained ? (
                        <span className="text-emerald-300">Retained</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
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
