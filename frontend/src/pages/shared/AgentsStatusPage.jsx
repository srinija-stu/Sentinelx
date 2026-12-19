import React, { useEffect, useState } from 'react';
import { Cpu, RefreshCw } from 'lucide-react';
import { systemApi } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadges';

export default function AgentsStatusPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await systemApi.agents();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-cyan-400" />
            Multi-Agent AI Architecture Status
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Live execution telemetry across all 6 coordinated SentinelX agents.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Loading agent telemetry...</div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data?.agents || []).map((ag) => (
              <div key={ag.name} className="soc-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{ag.name}</h3>
                  <StatusBadge status={ag.status} />
                </div>
                <p className="text-xs text-slate-400">{ag.role}</p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-400">Total Runs</span>
                    <div className="font-mono text-slate-100 font-semibold">{ag.total_runs}</div>
                  </div>
                  <div>
                    <span className="text-slate-400">Avg Latency</span>
                    <div className="font-mono text-cyan-300 font-semibold">{ag.avg_execution_ms} ms</div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-300 bg-[#080e1f] p-2 rounded border border-slate-800">
                  {ag.last_output}
                </div>
              </div>
            ))}
          </div>

          <div className="soc-card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 bg-[#080e1f]">
              <h2 className="text-sm font-semibold text-white">Recent Agent Execution History</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Agent</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4">Output Summary</th>
                    <th className="py-2.5 px-4">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {(data?.recent_runs || []).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {new Date(r.started_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-cyan-300">{r.agent_name}</td>
                      <td className="py-2.5 px-4 text-slate-300">{r.stage}</td>
                      <td className="py-2.5 px-4 text-slate-300">{r.output_summary}</td>
                      <td className="py-2.5 px-4 font-mono text-emerald-400">{r.execution_ms}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
