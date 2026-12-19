import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileBarChart,
  FileText,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Radar,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { systemApi } from '../services/api';
import { RoleBadge } from '../components/StatusBadges';

const NAV_BY_ROLE = {
  admin: [
    { label: 'Overview', to: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Management', to: '/admin/users', icon: Users },
    { label: 'Security Events', to: '/admin/events', icon: Activity },
    { label: 'Incidents', to: '/admin/incidents', icon: ShieldAlert },
    { label: 'AI Agent Status', to: '/admin/agents', icon: Cpu },
    { label: 'Hindsight Configuration', to: '/admin/hindsight', icon: Brain },
    { label: 'Audit Logs', to: '/admin/audit', icon: FileText },
    { label: 'Settings', to: '/admin/settings', icon: Settings },
  ],
  analyst: [
    { label: 'Overview', to: '/analyst/dashboard', icon: LayoutDashboard },
    { label: 'Live Monitoring', to: '/analyst/monitoring', icon: Radar },
    { label: 'Security Events', to: '/analyst/events', icon: Activity },
    { label: 'Incident Investigation', to: '/analyst/incidents', icon: Search },
    { label: 'Event Timeline', to: '/analyst/timeline', icon: History },
    { label: 'Threat Intelligence', to: '/analyst/threat-intel', icon: Shield },
    { label: 'Hindsight Memory', to: '/analyst/memory', icon: Brain },
    { label: 'AI Recommendations', to: '/analyst/recommendations', icon: Sparkles },
    { label: 'Reports', to: '/analyst/reports', icon: FileBarChart },
  ],
  manager: [
    { label: 'Overview', to: '/manager/dashboard', icon: LayoutDashboard },
    { label: 'Incident Review', to: '/manager/incidents', icon: ShieldAlert },
    { label: 'Approval Centre', to: '/manager/approvals', icon: CheckCircle2 },
    { label: 'Risk Assessment', to: '/manager/risk', icon: AlertTriangle },
    { label: 'AI Recommendations', to: '/manager/recommendations', icon: Sparkles },
    { label: 'Investigation History', to: '/manager/history', icon: History },
    { label: 'Team Performance', to: '/manager/performance', icon: TrendingUp },
    { label: 'Reports', to: '/manager/reports', icon: FileBarChart },
  ],
  auditor: [
    { label: 'Overview', to: '/auditor/dashboard', icon: LayoutDashboard },
    { label: 'Incident History', to: '/auditor/incidents', icon: ShieldAlert },
    { label: 'Audit Trail', to: '/auditor/audit', icon: FileText },
    { label: 'Approval History', to: '/auditor/approvals', icon: ClipboardCheck },
    { label: 'Investigation Reports', to: '/auditor/investigations', icon: Search },
    { label: 'Memory History', to: '/auditor/memory', icon: Brain },
    { label: 'Compliance Reports', to: '/auditor/compliance', icon: FileBarChart },
  ],
};

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [overviewMeta, setOverviewMeta] = useState(null);

  useEffect(() => {
    let mounted = true;
    systemApi
      .overview()
      .then((data) => {
        if (mounted) setOverviewMeta(data);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const navItems = NAV_BY_ROLE[user?.role] || [];
  const kpis = overviewMeta?.kpis || {};
  const hindsight = overviewMeta?.integrations?.hindsight;

  const notifications = [];
  if (kpis.pending_approvals > 0) {
    notifications.push({
      id: 'pending-approvals',
      text: `${kpis.pending_approvals} defensive response action(s) awaiting Manager approval.`,
      type: 'warning',
    });
  }
  if (kpis.critical_incidents > 0) {
    notifications.push({
      id: 'critical-incidents',
      text: `${kpis.critical_incidents} critical-severity incident(s) detected in SOC queue.`,
      type: 'critical',
    });
  }
  if (kpis.open_investigations > 0) {
    notifications.push({
      id: 'open-investigations',
      text: `${kpis.open_investigations} incident(s) currently open or under investigation.`,
      type: 'info',
    });
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#080e1f] border-r border-slate-800/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5 text-slate-950 stroke-[2.4]" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white leading-none">
                Sentinel<span className="text-cyan-400">X</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 mt-0.5">
                Agentic SOC
              </div>
            </div>
          </div>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          {user?.role === 'auditor' && (
            <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Read-Only Compliance Mode</span>
            </div>
          )}
          <div className="px-3 py-2 rounded-lg bg-[#0b1326] border border-slate-800 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Hindsight Memory</span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  hindsight?.connected ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hindsight?.connected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {hindsight?.connected ? 'Live' : 'Fallback'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 truncate">
              {hindsight?.connected ? hindsight.base_url : 'Local TF-IDF Similarity Engine'}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-[#080e1f]/90 backdrop-blur border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-mono">
                MVP Telemetry Mode
              </span>
              <span>Simulated Logs + Multi-Agent SOC</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-400" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 soc-card shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      SOC Notifications
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2 space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">No active notifications.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-2 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-300"
                        >
                          {n.text}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-800">
              <div className="hidden md:block text-right">
                <div className="text-sm font-medium text-slate-100 leading-tight">
                  {user?.full_name}
                </div>
                <div className="text-[11px] text-slate-400">{user?.email}</div>
              </div>
              <RoleBadge role={user?.role} />
              <button
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
