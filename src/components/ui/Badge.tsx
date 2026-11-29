import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeVariant =
  | 'neutral'
  | 'brand'
  | 'verified'
  | 'pending'
  | 'danger'
  | 'info'
  | 'parent'
  | 'tutor'
  | 'student'
  | 'admin';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: ReactNode;
}

const badgeVariantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-text-secondary border-slate-200',
  brand: 'bg-brand-100 text-brand-700 border-brand-700/20',
  verified: 'bg-emerald-50 text-status-verified border-emerald-200',
  pending: 'bg-accent-100 text-accent-600 border-amber-200',
  danger: 'bg-red-50 text-status-danger border-red-200',
  info: 'bg-blue-50 text-status-info border-blue-200',
  parent: 'bg-[#E6F2F5] text-[#0F4C5C] border-[#0F4C5C]/20',
  tutor: 'bg-[#EEF2FF] text-[#3730A3] border-[#3730A3]/20',
  student: 'bg-[#ECFDF5] text-[#047857] border-[#047857]/20',
  admin: 'bg-[#F1F5F9] text-[#334155] border-[#334155]/20',
};

export function Badge({
  variant = 'neutral',
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 whitespace-nowrap',
        badgeVariantClasses[variant],
        className,
      )}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
