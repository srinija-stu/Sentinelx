import React, { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { systemApi } from '../../services/api';

export default function TeamPerformancePage() {
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    systemApi
      .overview()
      .then((res) => setWorkload(res.analyst_workload || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-cyan-400" />
          SOC Team Performance &amp; Workload
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Active incident assignments and case resolution throughput across SOC analysts.
        </p>
      </div>

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Loading analyst metrics...</div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workload.map((a) => (
            <div key={a.analyst_id} className="soc-card p-5 space-y-3">
              <div>
                <div className="text-base font-semibold text-white">{a.name}</div>
                <div className="text-xs text-slate-400">{a.email}</div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-center text-xs">
                <div className="p-2 rounded bg-[#080e1f]">
                  <div className="text-slate-400">Assigned</div>
                  <div className="text-lg font-bold text-white">{a.total_assigned}</div>
                </div>
                <div className="p-2 rounded bg-[#080e1f]">
                  <div className="text-slate-400">Active</div>
                  <div className="text-lg font-bold text-cyan-300">{a.open_count}</div>
                </div>
                <div className="p-2 rounded bg-[#080e1f]">
                  <div className="text-slate-400">Resolved</div>
                  <div className="text-lg font-bold text-emerald-300">{a.resolved_count}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
