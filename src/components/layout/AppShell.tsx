import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, GraduationCap, LogOut, Menu, X } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { BRAND_CONFIG } from '@/config/brand';
import { ROLE_NAV_ITEMS } from '@/config/navigation';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { ROLE_METADATA, type UserRole } from '@/types/rbac';

const roleBadgeVariant: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

export function AppShell({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  if (!user) {
    return null;
  }

  const roleMeta = ROLE_METADATA[user.role];
  const navItems = ROLE_NAV_ITEMS[user.role];
  const mobilePrimaryItems = navItems.filter((item) => item.mobilePrimary).slice(0, 5);
  const activeNav = navItems.find((item) => location.pathname === item.to);
  const pageTitle = activeNav?.label ?? roleMeta.portalTitle;

  async function handleLogout() {
    await logout();
    setDrawerOpen(false);
    navigate('/login');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="px-4 py-4 border-b border-border-subtle">
        <Link
          to="/"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-brand-900 truncate">
              {BRAND_CONFIG.shortName}
            </p>
            <p className="text-[11px] text-text-secondary truncate">{BRAND_CONFIG.defaultCity}</p>
          </div>
        </Link>
        <div className="mt-3">
          <Badge variant={roleBadgeVariant[user.role]} className="w-full justify-center py-1">
            {roleMeta.portalTitle}
          </Badge>
        </div>
      </div>

      <nav aria-label="Portal navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand-100 text-brand-900 font-semibold'
                    : 'text-text-secondary hover:bg-surface-canvas hover:text-text-primary',
                )
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.phaseTag && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-text-secondary shrink-0">
                  {item.phaseTag}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-border-subtle p-3 space-y-2.5 bg-surface-canvas/50">
        <div className="flex items-center gap-2.5 px-1">
          <Avatar name={user.fullName} src={user.avatarUrl} role={user.role} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-text-primary truncate">{user.fullName}</p>
            <p className="text-xs text-text-secondary truncate">{user.email}</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          fullWidth
          leftIcon={<LogOut className="h-3.5 w-3.5" />}
          onClick={handleLogout}
        >
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-canvas flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-surface-card border-r border-border-subtle z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-surface-card h-full shadow-2xl z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-text-secondary hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-20 h-16 bg-surface-card/95 backdrop-blur border-b border-border-subtle px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open portal menu"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle text-text-primary hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-text-primary truncate">
                  {pageTitle}
                </h1>
                <Badge
                  variant={roleBadgeVariant[user.role]}
                  className="lg:hidden text-[10px] px-2 py-0"
                >
                  {roleMeta.label}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-card text-text-secondary hover:bg-surface-canvas hover:text-text-primary cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-bold text-white">
                0
              </span>
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-72 rounded-xl border border-border-subtle bg-surface-card p-3.5 shadow-lg z-40">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-text-primary">Notifications</p>
                  <span className="text-[10px] font-semibold text-text-secondary bg-slate-100 px-1.5 py-0.5 rounded">
                    Phase 5
                  </span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
                  You have 0 unread alerts. Live in-app, email, and SMS notification history unlocks in Phase 5.
                </p>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 pl-1">
              <Avatar name={user.fullName} src={user.avatarUrl} role={user.role} size="sm" />
              <span className="text-sm font-medium text-text-primary max-w-[140px] truncate">
                {user.fullName}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border-subtle bg-surface-card/98 backdrop-blur flex items-stretch justify-around min-h-[56px] px-1"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-[11px] font-medium min-w-0 transition-colors',
                  isActive ? 'text-brand-700 font-semibold' : 'text-text-secondary',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{item.mobileLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
