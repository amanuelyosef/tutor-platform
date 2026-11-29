import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import { ROLE_HOME_PATH, ROLE_METADATA, type UserRole } from '@/types/rbac';

const roleBadgeVariant: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

export function UnauthorizedPage() {
  const { user } = useAuth();
  const returnPath = user ? ROLE_HOME_PATH[user.role] : '/login';

  return (
    <div className="min-h-screen bg-surface-canvas flex items-center justify-center px-4 py-12">
      <Card padding="lg" className="w-full max-w-md text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-status-danger border border-red-200">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-text-primary">Access Restricted</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            This portal route is protected by role-based access control (RBAC) to uphold K–12 child
            safety and data isolation across accounts.
          </p>
        </div>

        {user && (
          <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3.5 flex items-center justify-between gap-2 text-left">
            <div>
              <p className="text-xs text-text-secondary">Currently signed in as</p>
              <p className="text-sm font-semibold text-text-primary">{user.fullName}</p>
            </div>
            <Badge variant={roleBadgeVariant[user.role]}>{ROLE_METADATA[user.role].label}</Badge>
          </div>
        )}

        <div className="pt-1">
          <Link to={returnPath}>
            <Button fullWidth size="lg" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              {user ? `Go to ${ROLE_METADATA[user.role].portalTitle}` : 'Go to Sign In'}
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
