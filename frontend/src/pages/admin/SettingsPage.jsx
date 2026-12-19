import React, { useEffect, useState } from 'react';
import { Save, Settings } from 'lucide-react';
import { systemApi } from '../../services/api';
import { SeverityBadge } from '../../components/StatusBadges';

export default function SettingsPage() {
  const [rules, setRules] = useState([]);
  const [platformConfig, setPlatformConfig] = useState({});
  const [integrations, setIntegrations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    systemApi
      .settings()
      .then((res) => {
        const list = res.settings || [];
        const rulesEntry = list.find((s) => s.key === 'detection_rules');
        const cfgEntry = list.find((s) => s.key === 'platform_config');
        setRules(rulesEntry?.value || []);
        setPlatformConfig(cfgEntry?.value || {});
        setIntegrations(res.integrations);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleRule = (ruleId) => {
    setRules((prev) =>
      prev.map((r) => (r.rule_id === ruleId ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      await systemApi.updateSetting('detection_rules', rules);
      await systemApi.updateSetting('platform_config', platformConfig);
      setMessage('Detection rules and platform guardrails saved and logged to audit trail.');
    } catch (err) {
      setMessage(err.response?.data?.detail || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="soc-card p-6 text-slate-400">Loading system settings...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-400" />
            Platform Settings &amp; Detection Rules
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Configure Python Detection Agent rules, SOC guardrails, and review external integration health.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-200">
          {message}
        </div>
      )}

      {/* Integration Health */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="soc-card p-4 text-xs space-y-1">
          <div className="font-semibold text-white">Hindsight Memory Client</div>
          <div className="text-slate-300">{integrations?.hindsight?.detail}</div>
          <div className="font-mono text-cyan-300">
            Bank: {integrations?.hindsight?.bank_id} | Mode: {integrations?.hindsight?.mode}
          </div>
        </div>
        <div className="soc-card p-4 text-xs space-y-1">
          <div className="font-semibold text-white">Google Gemini AI Synthesis</div>
          <div className="text-slate-300">
            {integrations?.gemini?.configured
              ? `Configured (${integrations.gemini.model})`
              : 'GEMINI_API_KEY not configured or offline — deterministic SOC synthesis active.'}
          </div>
          <div className="font-mono text-cyan-300">Mode: {integrations?.gemini?.mode}</div>
        </div>
      </div>

      {/* Platform Guardrails */}
      <div className="soc-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Safety &amp; Orchestration Guardrails</h2>
        <div className="grid md:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center justify-between p-3 rounded-lg bg-[#080e1f] border border-slate-800">
            <span className="text-slate-200">Require Manager Approval for Containment Actions</span>
            <input
              type="checkbox"
              checked={Boolean(platformConfig.require_manager_approval_for_containment)}
              onChange={(e) =>
                setPlatformConfig({
                  ...platformConfig,
                  require_manager_approval_for_containment: e.target.checked,
                })
              }
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-lg bg-[#080e1f] border border-slate-800">
            <span className="text-slate-200">Retain Only Confirmed Incident Outcomes in Hindsight</span>
            <input
              type="checkbox"
              checked={Boolean(platformConfig.hindsight_retain_confirmed_only)}
              onChange={(e) =>
                setPlatformConfig({
                  ...platformConfig,
                  hindsight_retain_confirmed_only: e.target.checked,
                })
              }
            />
          </label>
        </div>
      </div>

      {/* Configurable Detection Rules */}
      <div className="soc-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Configurable Detection Rules</h2>
        <div className="space-y-2.5">
          {rules.map((r) => (
            <div
              key={r.rule_id}
              className="p-3.5 rounded-lg bg-[#080e1f] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-cyan-300">{r.rule_id}</span>
                  <span className="text-sm font-semibold text-white">{r.name}</span>
                  <SeverityBadge severity={r.severity} />
                </div>
                <p className="text-xs text-slate-400 mt-1">{r.description}</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={Boolean(r.enabled)}
                  onChange={() => toggleRule(r.rule_id)}
                />
                <span>{r.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
