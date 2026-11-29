import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

const variantStyles: Record<AlertVariant, string> = {
  info: 'bg-brand-50 border-brand-700/20 text-brand-900',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  warning: 'bg-accent-100 border-amber-300 text-amber-950',
  danger: 'bg-red-50 border-red-200 text-red-950',
};

const iconColorStyles: Record<AlertVariant, string> = {
  info: 'text-brand-700',
  success: 'text-status-verified',
  warning: 'text-accent-600',
  danger: 'text-status-danger',
};

const defaultIcons: Record<AlertVariant, ReactNode> = {
  info: <Info className="h-5 w-5" aria-hidden="true" />,
  success: <CheckCircle2 className="h-5 w-5" aria-hidden="true" />,
  warning: <ShieldAlert className="h-5 w-5" aria-hidden="true" />,
  danger: <AlertCircle className="h-5 w-5" aria-hidden="true" />,
};

export function Alert({
  variant = 'info',
  title,
  children,
  icon,
  action,
  className,
}: AlertProps) {
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start gap-3',
        variantStyles[variant],
        className,
      )}
    >
      <div className={cn('shrink-0 mt-0.5', iconColorStyles[variant])}>
        {icon ?? defaultIcons[variant]}
      </div>
      <div className="flex-1 min-w-0">
        {title && <p className="text-sm font-semibold leading-snug">{title}</p>}
        <div className={cn('text-sm leading-relaxed opacity-90', title && 'mt-1')}>
          {children}
        </div>
      </div>
      {action && <div className="shrink-0 sm:self-center">{action}</div>}
    </div>
  );
}
