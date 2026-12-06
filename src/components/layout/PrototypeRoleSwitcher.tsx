import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronUp, RotateCcw, Sparkles, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { DEMO_PERSONAS } from '@/data/seedMockData';
import { cn } from '@/lib/cn';
import { DATA_PROVIDER } from '@/lib/firebase';
import { ROLE_HOME_PATH, ROLE_METADATA, type UserRole } from '@/types/rbac';

const roleBadgeMap: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

export function PrototypeRoleSwitcher() {
  const isEnabled =
    DATA_PROVIDER !== 'firebase' && import.meta.env.VITE_ENABLE_DEMO_SWITCHER !== 'false';
  const { user, switchDemoPersona, resetDemoData } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  if (!isEnabled) {
    return null;
  }

  const currentRoleLabel = user ? ROLE_METADATA[user.role].label : 'Guest';

  async function handleSelectPersona(userId: string, role: UserRole) {
    setBusyId(userId);
    setResetMessage(null);
    try {
      await switchDemoPersona(userId);
      setOpen(false);
      navigate(ROLE_HOME_PATH[role]);
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetDemo() {
    setBusyId('reset');
    try {
      const restored = await resetDemoData();
      setResetMessage('Seeded demo state restored.');
      if (!restored) {
        setOpen(false);
        navigate('/login');
      } else {
        navigate(ROLE_HOME_PATH[restored.role]);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed bottom-[4.5rem] right-3 sm:right-5 lg:bottom-5 z-40 flex flex-col items-end">
      {open && (
        <div
          role="dialog"
          aria-label="Prototype Demo Role Switcher"
          className="mb-2.5 w-[calc(100vw-1.5rem)] max-w-xs rounded-2xl border border-border-subtle bg-surface-card shadow-xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 bg-brand-900 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold tracking-wide uppercase">Demo Mode Switcher</p>
                <p className="text-[11px] text-slate-200">Instant Phase 1 RBAC preview</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close demo switcher"
              className="rounded-lg p-1 text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-2.5 space-y-1 max-h-80 overflow-y-auto">
            {DEMO_PERSONAS.map((persona) => {
              const isActive = user?.id === persona.userId;
              return (
                <button
                  key={persona.userId}
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => handleSelectPersona(persona.userId, persona.role)}
                  className={cn(
                    'w-full text-left rounded-xl px-3 py-2.5 transition-colors flex items-center justify-between gap-2 cursor-pointer border',
                    isActive
                      ? 'bg-brand-50 border-brand-700/25'
                      : 'bg-surface-card border-transparent hover:bg-surface-canvas hover:border-border-subtle',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-text-primary truncate">
                        {persona.label}
                      </span>
                      <Badge variant={roleBadgeMap[persona.role]} className="text-[10px] px-2 py-0">
                        {persona.badgeText}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary truncate mt-0.5">{persona.sublabel}</p>
                  </div>
                  {isActive && (
                    <Check className="h-4 w-4 text-brand-700 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-border-subtle bg-surface-canvas px-3 py-2.5 space-y-2">
            {resetMessage && (
              <p className="text-xs font-medium text-status-verified text-center">{resetMessage}</p>
            )}
            <Button
              variant="outline"
              size="sm"
              fullWidth
              isLoading={busyId === 'reset'}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={handleResetDemo}
            >
              Reset Demo Data
            </Button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full border border-brand-900/15 bg-brand-900 px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:bg-brand-700 transition-colors cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
        <span>Demo Mode: {currentRoleLabel}</span>
        <ChevronUp
          className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
