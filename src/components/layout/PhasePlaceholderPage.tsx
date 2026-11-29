import { Link } from 'react-router-dom';
import { ArrowLeft, Layers, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { ROLE_HOME_PATH } from '@/types/rbac';

export interface PhaseRequirementItem {
  code: string;
  text: string;
}

export interface PhasePlaceholderPageProps {
  title: string;
  phase: 2 | 3 | 4 | 5;
  description: string;
  requirements: PhaseRequirementItem[];
  icon?: LucideIcon;
}

export function PhasePlaceholderPage({
  title,
  phase,
  description,
  requirements,
  icon: Icon = Layers,
}: PhasePlaceholderPageProps) {
  const { user } = useAuth();
  const dashboardPath = user ? ROLE_HOME_PATH[user.role] : '/';

  return (
    <div className="max-w-3xl mx-auto">
      <Card padding="lg">
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-xl">{title}</CardTitle>
                <Badge variant="pending">Scheduled for Phase {phase}</Badge>
              </div>
              <CardDescription className="mt-1">{description}</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary mb-3">
              Planned SRS Scope for This Screen
            </p>
            <ul className="space-y-2.5">
              {requirements.map((req) => (
                <li key={req.code} className="flex items-start gap-2.5 text-sm">
                  <span className="rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700 shrink-0">
                    {req.code}
                  </span>
                  <span className="text-text-primary leading-relaxed">{req.text}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
            <p className="text-xs text-text-secondary">
              Phase 1 delivers the verified architecture, design system, auth flows, and role-guarded portal shells.
            </p>
            <Link to={dashboardPath}>
              <Button variant="primary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
