import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Eye, EyeOff, GraduationCap, LogIn, Sparkles } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { DEMO_PASSWORD, DEMO_PERSONAS } from '@/data/seedMockData';
import { cn } from '@/lib/cn';
import { DATA_PROVIDER } from '@/lib/firebase';
import {
  resolvePostAuthDestination,
  type AuthRedirectState,
  type UserRole,
} from '@/types/rbac';

const roleBadgeVariant: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = (location.state as AuthRedirectState | null) ?? null;
  const fromPath = redirectState?.from?.pathname;
  const selectedTutorName = redirectState?.selectedTutorName;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoOpen, setDemoOpen] = useState(true);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const signedInUser = await login(email, password);
      navigate(resolvePostAuthDestination(signedInUser.role, fromPath), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemoSignIn(demoEmail: string, demoPassword: string) {
    setError(null);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setSubmitting(true);
    try {
      const signedInUser = await login(demoEmail, demoPassword);
      navigate(resolvePostAuthDestination(signedInUser.role, fromPath), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in to demo account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-brand-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-display font-bold text-brand-900">{BRAND_CONFIG.shortName}</span>
          </Link>
        </div>

        <Card padding="lg">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-text-primary">Sign In</h1>
            <p className="text-sm text-text-secondary mt-1">
              Access your Parent, Tutor, Student, or Admin portal.
            </p>
          </div>

          {selectedTutorName && (
            <Alert variant="info" className="mb-5">
              Sign in with a Parent account to view <strong>{selectedTutorName}</strong>&apos;s
              full profile and request a tutoring session.
            </Alert>
          )}

          {error && (
            <Alert variant="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <div className="flex items-center justify-between text-xs">
              {DATA_PROVIDER === 'mock' ? (
                <span className="text-text-secondary">Demo password: {DEMO_PASSWORD}</span>
              ) : (
                <span className="text-text-secondary">Secured with Firebase Auth</span>
              )}
              <Link
                to="/forgot-password"
                className="font-semibold text-brand-700 hover:text-brand-600"
              >
                Forgot password?
              </Link>
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={submitting}
              leftIcon={<LogIn className="h-4 w-4" />}
            >
              Sign In
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-text-secondary">
            New to {BRAND_CONFIG.shortName}?{' '}
            <Link
              to={fromPath?.startsWith('/parent/') ? '/register?role=PARENT' : '/register'}
              state={location.state}
              className="font-semibold text-brand-700 hover:text-brand-600"
            >
              Create an account
            </Link>
          </p>
        </Card>

        {/* Quick Demo Sign-In Collapsible Box (Mock mode only) */}
        {DATA_PROVIDER === 'mock' && (
          <Card padding="none" className="overflow-hidden border-brand-700/20">
            <button
              type="button"
              onClick={() => setDemoOpen((prev) => !prev)}
              aria-expanded={demoOpen}
              className="w-full flex items-center justify-between px-4 py-3.5 bg-brand-50 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-700 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-brand-900">Quick Demo Sign-In</p>
                  <p className="text-xs text-text-secondary">
                    One-click login across all 5 seeded personas (password: {DEMO_PASSWORD})
                  </p>
                </div>
              </div>
              <ChevronDown
                className={cn(
                  'h-4 w-4 text-brand-700 transition-transform shrink-0',
                  demoOpen && 'rotate-180',
                )}
              />
            </button>

            {demoOpen && (
              <div className="p-3 space-y-2 bg-surface-card border-t border-border-subtle">
                {DEMO_PERSONAS.map((persona) => (
                  <button
                    key={persona.userId}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickDemoSignIn(persona.email, persona.password)}
                    className="w-full rounded-xl border border-border-subtle px-3 py-2.5 text-left hover:bg-surface-canvas hover:border-brand-700/30 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-text-primary">
                          {persona.label}
                        </span>
                        <Badge variant={roleBadgeVariant[persona.role]}>{persona.badgeText}</Badge>
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5 truncate">
                        {persona.email} • {persona.sublabel}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-brand-700 shrink-0">Sign In →</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
