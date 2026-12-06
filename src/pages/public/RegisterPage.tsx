import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, GraduationCap, Shield, UserCheck, Users } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService } from '@/services';
import { resolvePostAuthDestination, type AuthRedirectState } from '@/types/rbac';

type RegisterableRole = 'PARENT' | 'TUTOR';

interface PasswordStrength {
  score: number;
  label: string;
  barClass: string;
}

function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'Enter at least 8 characters', barClass: 'bg-slate-200 w-0' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak — add uppercase, numbers, or symbols', barClass: 'bg-status-danger w-1/4' };
  }
  if (score === 2) {
    return { score: 2, label: 'Fair — getting stronger', barClass: 'bg-accent-500 w-2/4' };
  }
  if (score === 3) {
    return { score: 3, label: 'Good — strong password', barClass: 'bg-brand-700 w-3/4' };
  }
  return { score: 4, label: 'Strong password', barClass: 'bg-status-verified w-full' };
}

export function RegisterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { register } = useAuth();
  const redirectState = (location.state as AuthRedirectState | null) ?? null;
  const fromPath = redirectState?.from?.pathname;
  const selectedTutorName = redirectState?.selectedTutorName;

  const initialRole: RegisterableRole =
    searchParams.get('role')?.toUpperCase() === 'TUTOR' ? 'TUTOR' : 'PARENT';

  const [role, setRole] = useState<RegisterableRole>(initialRole);
  const [locations, setLocations] = useState<string[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subCity, setSubCity] = useState('Bole');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const paramRole = searchParams.get('role')?.toUpperCase();
    if (paramRole === 'TUTOR' || paramRole === 'PARENT') {
      setRole(paramRole);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    curriculumService.getLocations().then((items) => {
      if (active) {
        setLocations(items);
        if (items.length > 0 && !items.includes(subCity)) {
          setSubCity(items[0]);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [subCity]);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  function handleRoleChange(nextRole: RegisterableRole) {
    setRole(nextRole);
    setSearchParams({ role: nextRole }, { state: location.state, replace: true });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!acceptedTerms) {
      setError('Please accept the Child Safeguarding Guidelines and Terms of Service to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({
        role,
        fullName,
        email,
        phone,
        subCity,
        password,
      });
      navigate(resolvePostAuthDestination(created.role, fromPath), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg space-y-5">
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
          <div className="mb-5">
            <h1 className="font-display text-2xl font-bold text-text-primary">
              Create Your Account
            </h1>
            <p className="text-sm text-text-secondary mt-1">
              Join {BRAND_CONFIG.fullName} as a Parent or Tutor in {BRAND_CONFIG.defaultCity}.
            </p>
          </div>

          {/* 2-Tab Role Selector */}
          <div
            role="tablist"
            aria-label="Account role"
            className="grid grid-cols-2 gap-2 rounded-xl bg-surface-canvas p-1.5 border border-border-subtle mb-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={role === 'PARENT'}
              onClick={() => handleRoleChange('PARENT')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition-colors cursor-pointer',
                role === 'PARENT'
                  ? 'bg-brand-700 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>I&apos;m a Parent</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={role === 'TUTOR'}
              onClick={() => handleRoleChange('TUTOR')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition-colors cursor-pointer',
                role === 'TUTOR'
                  ? 'bg-[#3730A3] text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>I&apos;m a Tutor</span>
            </button>
          </div>

          <Alert variant="info" icon={<Shield className="h-4 w-4" />} className="mb-5 py-3">
            <p className="text-xs leading-relaxed">
              Students do not register independently. Parents create and manage student profiles
              safely from the Parent Portal.
            </p>
          </Alert>

          {selectedTutorName && (
            <Alert variant="info" className="mb-5">
              Create a Parent account to view <strong>{selectedTutorName}</strong>&apos;s full
              profile and request a tutoring session.
            </Alert>
          )}

          {error && (
            <Alert variant="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Full Name"
              placeholder={role === 'PARENT' ? 'e.g., Selamawit Tadesse' : 'e.g., Abebe Kebede'}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Phone Number"
                type="tel"
                leftAddon={BRAND_CONFIG.phoneCountryCode}
                placeholder={BRAND_CONFIG.phonePlaceholder}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />

              <Select
                label={role === 'PARENT' ? 'Sub-City (Addis Ababa)' : 'Primary Service Sub-City'}
                value={subCity}
                onChange={(e) => setSubCity(e.target.value)}
                options={locations.map((loc) => ({ value: loc, label: loc }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="At least 8 characters"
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

              {/* Live Password Strength Bar */}
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-all duration-300', strength.barClass)}
                  />
                </div>
                <p className="text-[11px] text-text-secondary">{strength.label}</p>
              </div>
            </div>

            <Input
              label="Confirm Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />

            <label className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-canvas p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border-subtle text-brand-700 focus:ring-brand-700"
              />
              <span className="text-xs text-text-secondary leading-relaxed">
                I agree to the{' '}
                <strong className="text-text-primary">Child Safeguarding Guidelines</strong> and
                Terms of Service.{' '}
                {role === 'TUTOR' &&
                  'I understand my tutor profile remains hidden from search until an Administrator verifies my credentials.'}
              </span>
            </label>

            <Button type="submit" fullWidth size="lg" isLoading={submitting}>
              {role === 'PARENT' ? 'Create Parent Account' : 'Create Tutor Account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-text-secondary">
            Already have an account?{' '}
            <Link
              to="/login"
              state={location.state}
              className="font-semibold text-brand-700 hover:text-brand-600"
            >
              Sign In
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
