import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GraduationCap, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { ROLE_HOME_PATH } from '@/types/rbac';

export function PublicNavbar() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const findTutorsPath = user?.role === 'PARENT' ? '/parent/discover' : '/tutors';
  const isFindTutorsActive = location.pathname === '/tutors';

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface-card/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 gap-3">
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white shadow-xs">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-base sm:text-lg font-bold tracking-tight text-brand-900 truncate">
              {BRAND_CONFIG.shortName}
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-text-secondary leading-none">
              {BRAND_CONFIG.market} K–12 Tutoring
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-text-secondary">
          <Link
            to={findTutorsPath}
            className={cn(
              'hover:text-brand-700 transition-colors',
              isFindTutorsActive && 'text-brand-700 font-semibold',
            )}
          >
            Find Tutors
          </Link>
          <a href="/#curricula" className="hover:text-brand-700 transition-colors">
            Curricula
          </a>
          <a href="/#how-it-works" className="hover:text-brand-700 transition-colors">
            How It Works
          </a>
          <a href="/#stories" className="hover:text-brand-700 transition-colors">
            Stories
          </a>
        </nav>

        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          {user ? (
            <Link to={ROLE_HOME_PATH[user.role]}>
              <Button size="md">Go to Dashboard</Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="md">
                  Sign In
                </Button>
              </Link>
              <Link to="/register?role=PARENT">
                <Button size="md">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          className="sm:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle text-text-primary hover:bg-slate-100 cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="sm:hidden border-t border-border-subtle bg-surface-card px-4 py-4 space-y-3">
          <div className="flex flex-col gap-2 text-sm font-medium text-text-secondary">
            <Link
              to={findTutorsPath}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'py-1.5 hover:text-brand-700',
                isFindTutorsActive && 'text-brand-700 font-semibold',
              )}
            >
              Find Tutors
            </Link>
            <a
              href="/#curricula"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-brand-700"
            >
              Curricula
            </a>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-brand-700"
            >
              How It Works
            </a>
            <a
              href="/#stories"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-brand-700"
            >
              Stories
            </a>
          </div>
          <div className="pt-2 border-t border-border-subtle flex flex-col gap-2">
            {user ? (
              <Link to={ROLE_HOME_PATH[user.role]} onClick={() => setMobileOpen(false)}>
                <Button fullWidth>Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" fullWidth>
                    Sign In
                  </Button>
                </Link>
                <Link to="/register?role=PARENT" onClick={() => setMobileOpen(false)}>
                  <Button fullWidth>Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
