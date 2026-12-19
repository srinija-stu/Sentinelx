import React, { useEffect, useState } from 'react';
import { Globe, Shield } from 'lucide-react';
import { systemApi } from '../../services/api';

export default function ThreatIntelPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    systemApi
      .threatIntel()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="soc-card p-6 text-slate-400">Loading threat intelligence catalog...</div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-cyan-400" />
          Threat Intelligence &amp; MITRE ATT&amp;CK
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          {data?.disclaimer}
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="soc-card p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Globe className="w-4 h-4 text-rose-400" />
            Simulated IP &amp; Domain Indicators
          </h2>
          <div className="space-y-2">
            {(data?.ips || []).map((item) => (
              <div key={item.ip} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs flex justify-between gap-3">
                <div>
                  <div className="font-mono text-sm text-white">{item.ip}</div>
                  <div className="text-slate-400 mt-0.5">{item.category} · {item.asn} ({item.country})</div>
                </div>
                <div className="text-right">
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
                    {item.reputation}
                  </span>
                  <div className="text-slate-400 mt-1">Conf: {item.confidence}%</div>
                </div>
              </div>
            ))}
            {(data?.domains || []).map((d) => (
              <div key={d.domain} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs flex justify-between gap-3">
                <div>
                  <div className="font-mono text-sm text-white">{d.domain}</div>
                  <div className="text-slate-400 mt-0.5">{d.category}</div>
                </div>
                <div className="text-right">
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                    {d.reputation}
                  </span>
                  <div className="text-slate-400 mt-1">Conf: {d.confidence}%</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="soc-card p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Mapped MITRE ATT&amp;CK Techniques
          </h2>
          <div className="space-y-2">
            {(data?.mitre_techniques || []).map((t, idx) => (
              <div key={`${t.technique_id}-${idx}`} className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-cyan-300">
                    {t.technique_id} — {t.name}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">{t.tactic}</span>
                </div>
                <p className="text-slate-400 mt-1">{t.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
