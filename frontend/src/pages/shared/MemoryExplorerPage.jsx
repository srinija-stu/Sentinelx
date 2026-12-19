import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, Database, Search, Sparkles } from 'lucide-react';
import { memoryApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { KpiCard } from '../../components/StatusBadges';

export default function MemoryExplorerPage({ readOnly = false }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [recallQuery, setRecallQuery] = useState('');
  const [recallResults, setRecallResults] = useState(null);
  const [recalling, setRecalling] = useState(false);

  const loadMemories = useCallback(async () => {
    try {
      const params = {};
      if (categoryFilter) params.category = categoryFilter;
      if (directionFilter) params.direction = directionFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const res = await memoryApi.list(params);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, directionFilter, searchQuery]);

  useEffect(() => {
    loadMemories();
  }, [loadMemories]);

  const handleSemanticRecall = async (e) => {
    e.preventDefault();
    if (!recallQuery.trim() || readOnly) return;
    setRecalling(true);
    try {
      const res = await memoryApi.recall({
        query: recallQuery.trim(),
        current_patterns: ['failed_login', 'unusual_login', 'resource_access'],
        limit: 5,
      });
      setRecallResults(res);
    } finally {
      setRecalling(false);
    }
  };

  const hsStatus = data?.hindsight_status;
  const summary = data?.summary || {};
  const memories = data?.memories || [];
  const basePath = `/${user?.role || 'analyst'}/incidents`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Brain className="w-5 h-5 text-cyan-400" />
            Hindsight Experiential Memory
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Stores confirmed incident lessons and retrieves relevant historical context for active investigations.
          </p>
        </div>
        <div
          className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
            hsStatus?.connected
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
          }`}
        >
          {hsStatus?.connected
            ? `Hindsight Live (${hsStatus.base_url})`
            : 'Local Fallback Mode (Hindsight service unreachable)'}
        </div>
      </div>

      {hsStatus && (
        <div className="soc-card p-3 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Bank ID:</strong> <code className="text-cyan-300">{hsStatus.bank_id}</code> · {hsStatus.detail}
          </span>
          <span className="text-slate-400">Only verified, confirmed outcomes are retained; secrets/PII excluded.</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Retained Memories" value={summary.total_retained ?? 0} subtitle="Confirmed reusable lessons" icon={Database} accent="cyan" />
        <KpiCard title="Memory Retrievals" value={summary.total_recalled ?? 0} subtitle="Historical matches linked" icon={Sparkles} accent="blue" />
        <KpiCard title="Incident & Context" value={(summary.categories?.incident || 0) + (summary.categories?.context || 0)} subtitle="Pattern & telemetry records" icon={Brain} accent="violet" />
        <KpiCard title="Action & Outcome" value={(summary.categories?.action || 0) + (summary.categories?.outcome || 0)} subtitle="Verified response playbooks" icon={Brain} accent="emerald" />
      </div>

      {/* Live Memory Recall Query (Disabled for Read-Only Auditor) */}
      {!readOnly && user?.role !== 'auditor' && (
        <div className="soc-card p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Query Hindsight Memory Recall</h2>
          <form onSubmit={handleSemanticRecall} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="Describe current suspicious indicators (e.g., repeated failed logins followed by Moscow SSO login and payroll vault access)..."
              className="soc-input flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={recalling}
              className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold whitespace-nowrap"
            >
              {recalling ? 'Searching Memory...' : 'Recall Similar Incidents'}
            </button>
          </form>

          {recallResults && (
            <div className="pt-2 space-y-2">
              <div className="text-xs text-slate-400">
                Mode: <strong className="text-cyan-300">{recallResults.mode}</strong> · Found{' '}
                {recallResults.results?.length || 0} match(es)
              </div>
              {recallResults.results?.map((r, i) => (
                <div key={i} className="p-3 rounded-lg bg-[#080e1f] border border-cyan-500/30 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-white">{r.title}</span>
                    <span className="font-mono text-cyan-300">
                      Score: {Math.round((r.similarity_score || 0) * 100)}%
                    </span>
                  </div>
                  <p className="text-slate-300">{r.summary}</p>
                  <p className="text-emerald-300">Why retrieved: {r.why_retrieved}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="soc-card p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter stored memories..."
            className="soc-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="soc-input px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          <option value="incident">Incident Memory</option>
          <option value="context">Context Memory</option>
          <option value="action">Action Memory</option>
          <option value="outcome">Outcome Memory</option>
        </select>
        <select
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value)}
          className="soc-input px-3 py-2 text-sm"
        >
          <option value="">Retained &amp; Recalled</option>
          <option value="retained">Retained Only</option>
          <option value="recalled">Recalled Only</option>
        </select>
      </div>

      {/* Memory Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {loading ? (
          <div className="soc-card p-6 text-slate-400">Loading memory bank...</div>
        ) : memories.length === 0 ? (
          <div className="soc-card p-6 text-slate-400">No memory records match your filter.</div>
        ) : (
          memories.map((m) => (
            <div key={m.id} className="soc-card p-4 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-cyan-300">{m.memory_uid}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                      {m.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded uppercase font-medium ${
                        m.direction === 'retained'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-blue-500/15 text-blue-300'
                      }`}
                    >
                      {m.direction}
                    </span>
                    {m.direction === 'recalled' && m.similarity_score != null && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono">
                        {Math.round(m.similarity_score * 100)}% match
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-semibold text-white">{m.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{m.summary}</p>
                {m.lesson_learned && (
                  <div className="p-2.5 rounded bg-[#080e1f] border border-slate-800 text-xs text-emerald-200">
                    <strong>Lesson:</strong> {m.lesson_learned}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Mode: {m.source_mode}</span>
                {m.incident_id && (
                  <Link to={`${basePath}/${m.incident_id}`} className="text-cyan-400 hover:underline">
                    Linked Incident: {m.incident_uid || `#${m.incident_id}`} &rarr;
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
