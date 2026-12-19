import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Lock } from 'lucide-react';
import { approvalsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function ApprovalHistoryPage() {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    approvalsApi
      .list()
      .then((res) => setApprovals(res.approvals || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-cyan-400" />
          Approval Decision History
        </h1>
        <p className="text-sm text-slate-400 mt-0.5 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          Read-only ledger of all response action approval requests and Manager governance decisions.
        </p>
      </div>

      <div className="soc-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#080e1f] text-slate-400 uppercase">
                <th className="py-3 px-4">Incident</th>
                <th className="py-3 px-4">Proposed Action</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Decision</th>
                <th className="py-3 px-4">Reviewer</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Decided At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading approval history...
                  </td>
                </tr>
              ) : (
                approvals.map((ap) => (
                  <tr key={ap.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono">
                      <Link to={`/auditor/incidents/${ap.incident_id}`} className="text-cyan-300 hover:underline">
                        {ap.incident_uid}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-100 font-medium">{ap.action_title}</td>
                    <td className="py-3 px-4">
                      <SeverityBadge severity={ap.action_priority} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={ap.decision} />
                    </td>
                    <td className="py-3 px-4 text-slate-300">{ap.reviewer_name || 'Pending'}</td>
                    <td className="py-3 px-4 text-slate-400 max-w-xs">{ap.reason || '—'}</td>
                    <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                      {ap.decided_at ? new Date(ap.decided_at).toLocaleString() : '—'}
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
