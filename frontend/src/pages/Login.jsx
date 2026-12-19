import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Brain,
  Cpu,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { ROLE_HOME } from '../components/ProtectedRoute';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showForgot, setShowForgot] = useState(false);
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(ROLE_HOME[user.role] || '/analyst/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const data = await login(email.trim(), password, rememberMe);
      navigate(data.redirect_path || ROLE_HOME[data.user?.role] || '/analyst/dashboard', {
        replace: true,
      });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Authentication failed. Verify your credentials and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setForgotLoading(true);
    setForgotMessage('');
    try {
      const targetEmail = email.trim() || 'user@sentinelx.demo';
      const res = await authApi.forgotPassword(targetEmail);
      setForgotMessage(res.message);
    } catch {
      setForgotMessage(
        'Self-service password recovery is not configured in this MVP. Contact your SentinelX Administrator.'
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 relative overflow-hidden flex items-center justify-center p-4">
      {/* Subtle animated cyber grid & ambient accents */}
      <div
        className="pointer-events-none absolute inset-0 animate-subtle-grid"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(30,41,59,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,41,59,0.28) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-600/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-cyan-500/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-4xl grid lg:grid-cols-5 bg-[#090f1f]/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Left Brand & Architecture Panel */}
        <div className="lg:col-span-2 bg-gradient-to-b from-[#0d1630] to-[#080e1f] p-8 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Shield className="w-6 h-6 text-slate-950 stroke-[2.4]" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Sentinel<span className="text-cyan-400">X</span>
                </h1>
                <p className="text-xs text-cyan-300/90 font-medium">
                  Agentic AI Cybersecurity Platform
                </p>
              </div>
            </div>

            <p className="mt-6 text-sm text-slate-300 leading-relaxed">
              Memory-driven Security Operations Centre coordinating specialized AI agents to
              correlate telemetry, recall verified past incidents via Hindsight, and enforce
              human-in-the-loop defensive approvals.
            </p>

            <div className="mt-6 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-slate-300">
                <Cpu className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>6 Coordinated Agents: Detection, Investigation, Threat Intel, Hindsight, Response &amp; Orchestrator</span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-slate-300">
                <Brain className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>Hindsight experiential memory recalls confirmed lessons for new incidents</span>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Role-based access control &amp; immutable audit logging</span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-800/80">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Supported SOC Roles (Single Portal)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-300">
              <button
                type="button"
                onClick={() => setEmail('admin@sentinelx.demo')}
                className="text-left px-2 py-1 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition-colors"
              >
                admin@sentinelx.demo
              </button>
              <button
                type="button"
                onClick={() => setEmail('analyst@sentinelx.demo')}
                className="text-left px-2 py-1 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition-colors"
              >
                analyst@sentinelx.demo
              </button>
              <button
                type="button"
                onClick={() => setEmail('manager@sentinelx.demo')}
                className="text-left px-2 py-1 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition-colors"
              >
                manager@sentinelx.demo
              </button>
              <button
                type="button"
                onClick={() => setEmail('auditor@sentinelx.demo')}
                className="text-left px-2 py-1 rounded bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition-colors"
              >
                auditor@sentinelx.demo
              </button>
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-3 p-8 sm:p-10 flex flex-col justify-center">
          <div>
            <h2 className="text-xl font-semibold text-white">Sign in to SentinelX SOC</h2>
            <p className="mt-1 text-sm text-slate-400">
              Enter your organization credentials. You will be routed to your role dashboard automatically.
            </p>
          </div>

          {error && (
            <div className="mt-5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 flex items-start gap-2.5 text-sm text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="email" className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sentinelx.demo"
                  className="soc-input w-full pl-10 pr-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="soc-input w-full pl-10 pr-10 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
                />
                <span>Keep session active (7 days)</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setShowForgot((v) => !v);
                  if (!showForgot) handleForgotPassword();
                }}
                className="text-cyan-400 hover:text-cyan-300 font-medium"
              >
                Forgot password?
              </button>
            </div>

            {showForgot && (
              <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200">
                {forgotLoading ? 'Checking recovery policy...' : forgotMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/15"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In to SentinelX</span>
              )}
            </button>
          </form>

          <p className="mt-6 text-[11px] text-slate-500 text-center">
            Protected by HTTP-only signed session cookies &amp; backend RBAC enforcement.
          </p>
        </div>
      </div>
    </div>
  );
}
