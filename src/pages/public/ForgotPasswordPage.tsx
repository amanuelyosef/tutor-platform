import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, GraduationCap, Mail } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { BRAND_CONFIG } from '@/config/brand';
import { authService } from '@/services';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await authService.requestPasswordReset(email);
      setConfirmationMessage(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send recovery instructions.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-brand-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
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
            <h1 className="font-display text-2xl font-bold text-text-primary">Reset Password</h1>
            <p className="text-sm text-text-secondary mt-1">
              Enter your registered email address and we&apos;ll send password recovery steps.
            </p>
          </div>

          {error && (
            <Alert variant="danger" className="mb-4">
              {error}
            </Alert>
          )}

          {confirmationMessage ? (
            <div className="space-y-5">
              <Alert
                variant="success"
                title="Recovery Instructions Sent"
                icon={<CheckCircle2 className="h-5 w-5" />}
              >
                {confirmationMessage}
              </Alert>

              <Link to="/login" className="block">
                <Button fullWidth variant="primary">
                  Return to Sign In
                </Button>
              </Link>
            </div>
          ) : (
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

              <Button
                type="submit"
                fullWidth
                size="lg"
                isLoading={submitting}
                leftIcon={<Mail className="h-4 w-4" />}
              >
                Send Reset Link
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
