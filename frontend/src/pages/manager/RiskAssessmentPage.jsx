import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { incidentsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function RiskAssessmentPage() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    incidentsApi
      .list()
      .then((res) => {
        const sorted = [...(res.incidents || [])].sort((a, b) => b.risk_score - a.risk_score);
        setIncidents(sorted);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          Business Risk Assessment Matrix
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Incidents prioritized by composite detection risk score, affected assets, and pending containment approvals.
        </p>
      </div>

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Assessing risk posture...</div>
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <div key={inc.id} className="soc-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Link to={`/manager/incidents/${inc.id}`} className="font-mono text-xs text-cyan-300 hover:underline">
                    {inc.incident_uid}
                  </Link>
                  <SeverityBadge severity={inc.severity} />
                  <StatusBadge status={inc.status} />
                </div>
                <div className="text-sm font-semibold text-white">{inc.title}</div>
                <div className="text-xs text-slate-400">
                  Account: {inc.affected_user || 'N/A'} · Device: {inc.affected_device || 'N/A'} · Pending Approvals:{' '}
                  {inc.pending_approvals_count}
                </div>
              </div>
              <div className="w-full md:w-56">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Composite Risk</span>
                  <span className="font-mono font-semibold text-white">{inc.risk_score}/100</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      inc.risk_score >= 80
                        ? 'bg-rose-500'
                        : inc.risk_score >= 55
                        ? 'bg-amber-500'
                        : 'bg-cyan-500'
                    }`}
                    style={{ width: `${Math.min(100, inc.risk_score)}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
