import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { approvalsApi } from '../../services/api';
import { SeverityBadge, StatusBadge } from '../../components/StatusBadges';

export default function ApprovalCentrePage() {
  const [approvals, setApprovals] = useState([]);
  const [counts, setCounts] = useState({});
  const [filterDecision, setFilterDecision] = useState('Pending');
  const [loading, setLoading] = useState(true);
  const [activeApproval, setActiveApproval] = useState(null);
  const [decisionType, setDecisionType] = useState('Approved');
  const [reason, setReason] = useState('');
  const [riskNotes, setRiskNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await approvalsApi.list(filterDecision || undefined);
      setApprovals(data.approvals || []);
      setCounts(data.counts || {});
    } finally {
      setLoading(false);
    }
  }, [filterDecision]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const openDecisionModal = (ap, decision) => {
    setActiveApproval(ap);
    setDecisionType(decision);
    setReason('');
    setRiskNotes('');
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await approvalsApi.decide(activeApproval.id, {
        decision: decisionType,
        reason,
        business_risk_assessment: riskNotes,
      });
      setActiveApproval(null);
      setFeedback({ type: 'success', text: res.message });
      await loadApprovals();
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.detail || 'Decision submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-cyan-400" />
            Manager Approval Centre
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Review AI investigation findings, supporting evidence, and Hindsight memory context before authorizing response actions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { label: `Pending (${counts.pending ?? 0})`, val: 'Pending' },
            { label: `Approved (${counts.approved ?? 0})`, val: 'Approved' },
            { label: `Rejected (${counts.rejected ?? 0})`, val: 'Rejected' },
            { label: 'All Decisions', val: '' },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => setFilterDecision(tab.val)}
              className={`px-3 py-1.5 rounded-lg border font-medium ${
                filterDecision === tab.val
                  ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                  : 'bg-slate-800/70 text-slate-300 border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="soc-card p-6 text-slate-400">Loading approval queue...</div>
      ) : approvals.length === 0 ? (
        <div className="soc-card p-8 text-center text-slate-400">
          No approval items in this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {approvals.map((ap) => (
            <div key={ap.id} className="soc-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/manager/incidents/${ap.incident_id}`}
                      className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-cyan-300 hover:underline"
                    >
                      {ap.incident_uid}
                    </Link>
                    <SeverityBadge severity={ap.action_priority} />
                    <StatusBadge status={ap.decision} />
                    {ap.recalled_memories_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                        <Brain className="w-3 h-3" />
                        {ap.recalled_memories_count} Hindsight match(es)
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-white mt-2">{ap.action_title}</h3>
                  <p className="text-xs text-slate-400">
                    Incident: {ap.incident_title} · Target User: {ap.affected_user || 'N/A'} · IP:{' '}
                    <span className="font-mono">{ap.source_ip || 'N/A'}</span>
                  </p>
                </div>

                {ap.decision === 'Pending' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openDecisionModal(ap, 'Approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      onClick={() => openDecisionModal(ap, 'Rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      onClick={() => openDecisionModal(ap, 'More Investigation Requested')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Request Investigation
                    </button>
                  </div>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 space-y-1">
                  <div className="font-semibold text-slate-300 uppercase">Action Details &amp; Impact</div>
                  <p className="text-slate-200">{ap.action_description}</p>
                  <p className="text-slate-400"><strong>Rationale:</strong> {ap.action_rationale}</p>
                  <p className="text-amber-300"><strong>Business Impact:</strong> {ap.business_impact}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#080e1f] border border-slate-800 space-y-1">
                  <div className="font-semibold text-slate-300 uppercase">AI Investigation Summary</div>
                  <p className="text-slate-200">{ap.ai_reasoning_summary || 'See incident investigation report.'}</p>
                  {ap.memory_influence && (
                    <p className="text-cyan-300 pt-1">
                      <strong>Hindsight Guidance:</strong> {ap.memory_influence}
                    </p>
                  )}
                </div>
              </div>

              {ap.decision !== 'Pending' && ap.reason && (
                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
                  <strong>Decision by {ap.reviewer_name}:</strong> {ap.reason}{' '}
                  {ap.business_risk_assessment && `| Risk Note: ${ap.business_risk_assessment}`}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Decision Modal */}
      {activeApproval && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="soc-card w-full max-w-md p-6">
            <h3 className="text-lg font-semibold text-white">
              Confirm Decision: {decisionType}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Action: {activeApproval.action_title} ({activeApproval.incident_uid}). Note: In MVP mode, approval updates SentinelX state and creates an immutable audit record without altering external directories.
            </p>
            <form onSubmit={handleDecisionSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Decision Justification (Required)</label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Provide clear governance rationale..."
                  className="soc-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Business Risk Assessment</label>
                <input
                  type="text"
                  value={riskNotes}
                  onChange={(e) => setRiskNotes(e.target.value)}
                  placeholder="e.g., High data exposure risk outweighs brief user sign-in reset"
                  className="soc-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveApproval(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                >
                  {submitting ? 'Submitting...' : `Submit ${decisionType}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
