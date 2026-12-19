import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { incidentsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function InvestigationReportsPage() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    incidentsApi
      .list()
      .then((res) => setIncidents(res.incidents || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Search className="w-5 h-5 text-cyan-400" />
          Investigation Reports (Read-Only)
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Inspect full AI investigation findings, forensic evidence, Hindsight recalls, and confirmed outcomes.
        </p>
      </div>

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Loading investigation reports...</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {incidents.map((inc) => (
            <div key={inc.id} className="soc-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-cyan-300">{inc.incident_uid}</span>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={inc.severity} />
                  <StatusBadge status={inc.status} />
                </div>
              </div>
              <h3 className="text-sm font-semibold text-white">{inc.title}</h3>
              <p className="text-xs text-slate-400 line-clamp-2">{inc.description}</p>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Events: {inc.events_count} · Recalled Memories: {inc.recalled_memories_count}</span>
                <Link to={`/auditor/incidents/${inc.id}`} className="text-cyan-400 hover:underline font-medium">
                  Inspect Report &rarr;
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
