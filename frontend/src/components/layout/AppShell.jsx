import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTenant } from '../../context/TenantContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatBytes } from '../../lib/format.js';
import ProgressBar from '../ui/ProgressBar.jsx';
import Badge from '../ui/Badge.jsx';

const mainLinks = [
  { to: '/app', label: 'Dashboard', end: true, icon: '▦' },
  { to: '/app/files', label: 'All files', icon: '🗂' },
  { to: '/app/recent', label: 'Recent files', icon: '🕒' },
  { to: '/app/shared', label: 'Shared files', icon: '🔗' },
  { to: '/app/storage', label: 'Storage usage', icon: '📊' },
];

const orgLinks = [
  { to: '/app/members', label: 'Members', icon: '👥' },
  { to: '/app/activity', label: 'Activity logs', icon: '📋' },
  { to: '/app/settings', label: 'Organization settings', icon: '⚙️', ownerOnly: true },
];

const accountLinks = [{ to: '/app/profile', label: 'Profile settings', icon: '👤' }];

function navClass({ isActive }) {
  return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;
}

function SidebarContent({ onNavigate }) {
  const { tenants, activeTenant, activeTenantId, role, isOwner, setActiveTenant, usage } = useTenant();
  const percent = usage?.percentUsed ?? 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
          CD
        </span>
        <div>
          <p className="text-sm font-bold text-slate-900">CampusDrive</p>
          <p className="text-xs text-slate-500">File vault</p>
        </div>
      </div>

      <div className="px-3">
        <label htmlFor="tenant-switcher" className="label text-xs">
          Organization
        </label>
        <select
          id="tenant-switcher"
          className="input py-1.5 text-sm"
          value={activeTenantId || ''}
          onChange={(e) => {
            setActiveTenant(e.target.value);
            onNavigate?.();
          }}
        >
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {activeTenant && (
          <div className="mt-2 flex items-center gap-2">
            <Badge variant={role === 'owner' ? 'blue' : 'gray'}>
              {role === 'owner' ? 'Owner' : 'Member'}
            </Badge>
            <span className="truncate text-xs text-slate-500" title={activeTenant.name}>
              {activeTenant.name}
            </span>
          </div>
        )}
      </div>

      <nav className="mt-5 flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        <div>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Files
          </p>
          <div className="space-y-0.5">
            {mainLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={navClass}
                onClick={onNavigate}
              >
                <span aria-hidden="true" className="w-4 text-center">
                  {item.icon}
                </span>
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>

        <div>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Organization
          </p>
          <div className="space-y-0.5">
            {orgLinks
              .filter((item) => !item.ownerOnly || isOwner)
              .map((item) => (
                <NavLink key={item.to} to={item.to} className={navClass} onClick={onNavigate}>
                  <span aria-hidden="true" className="w-4 text-center">
                    {item.icon}
                  </span>
                  {item.label}
                </NavLink>
              ))}
          </div>
        </div>

        <div>
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Account
          </p>
          <div className="space-y-0.5">
            {accountLinks.map((item) => (
              <NavLink key={item.to} to={item.to} className={navClass} onClick={onNavigate}>
                <span aria-hidden="true" className="w-4 text-center">
                  {item.icon}
                </span>
                {item.label}
              </NavLink>
            ))}
            <NavLink to="/onboarding" className={navClass} onClick={onNavigate}>
              <span aria-hidden="true" className="w-4 text-center">
                ＋
              </span>
              New organization
            </NavLink>
            <NavLink to="/join" className={navClass} onClick={onNavigate}>
              <span aria-hidden="true" className="w-4 text-center">
                ⇥
              </span>
              Join with code
            </NavLink>
          </div>
        </div>
      </nav>

      <div className="border-t border-slate-200 px-4 py-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600">Storage</span>
          <span className="text-slate-500">
            {usage
              ? `${formatBytes(usage.usedBytes)} / ${formatBytes(usage.limitBytes)}`
              : '—'}
          </span>
        </div>
        <ProgressBar percent={percent} />
        <Link
          to="/app/storage"
          onClick={onNavigate}
          className="mt-2 inline-block text-xs text-blue-600 hover:underline"
        >
          View usage
        </Link>
      </div>
    </div>
  );
}

function Topbar({ onMenu }) {
  const { profile, signOut } = useAuth();
  const { activeTenant, role } = useTenant();
  const toast = useToast();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const name = profile?.full_name || 'User';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      toast.success('You are signed out.');
      navigate('/login', { replace: true });
    } catch {
      toast.error('Could not sign out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
        >
          ☰
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {activeTenant?.name || 'CampusDrive'}
          </p>
          <p className="text-xs text-slate-500">
            {role === 'owner' ? 'Owner' : 'Member'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <Link
          to="/app/profile"
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100"
          title="Profile settings"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
            {initials || 'U'}
          </span>
          <span className="hidden max-w-[140px] truncate text-sm font-medium text-slate-700 sm:inline">
            {name}
          </span>
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </header>
  );
}

export default function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
