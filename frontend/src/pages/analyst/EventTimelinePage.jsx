import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { eventsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function EventTimelinePage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    eventsApi
      .list({ limit: 80 })
      .then((res) => setEvents(res.events || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <History className="w-5 h-5 text-cyan-400" />
          Cross-Platform Event Timeline
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Chronological security telemetry across IAM, CloudTrail, EDR, DLP, VPN, and Firewall sensors.
        </p>
      </div>

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Building chronological timeline...</div>
      ) : (
        <div className="soc-card p-5">
          <div className="relative pl-6 border-l border-slate-700 space-y-4">
            {events.map((ev) => (
              <div key={ev.id} className="relative">
                <span
                  className={`absolute -left-[29px] top-1.5 w-3 h-3 rounded-full border-2 border-[#050914] ${
                    ev.status === 'Normal' ? 'bg-slate-500' : 'bg-cyan-400'
                  }`}
                />
                <div className="p-3.5 rounded-lg bg-[#080e1f] border border-slate-800 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-cyan-300">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                        {ev.source} · {ev.event_type}
                      </span>
                      <SeverityBadge severity={ev.severity} />
                      <StatusBadge status={ev.status} />
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-white">{ev.action}</div>
                  <div className="text-slate-400">
                    User: {ev.username || 'N/A'} | IP: {ev.source_ip || 'N/A'} ({ev.location || 'Unknown'}) | Resource: {ev.resource || 'N/A'}
                  </div>
                  {ev.detection_reason && <p className="text-slate-300">{ev.detection_reason}</p>}
                  {ev.incident_ids?.length > 0 && (
                    <div className="pt-1">
                      <Link
                        to={`/analyst/incidents/${ev.incident_ids[0]}`}
                        className="text-cyan-400 hover:underline font-medium"
                      >
                        Investigate Linked Incident #{ev.incident_ids[0]} &rarr;
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
