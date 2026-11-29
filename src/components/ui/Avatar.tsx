import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { UserRole } from '@/types/rbac';

export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  role?: UserRole;
  className?: string;
}

const sizeClasses: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-14 w-14 text-lg',
};

const roleColors: Record<UserRole, string> = {
  PARENT: 'bg-[#E6F2F5] text-[#0F4C5C] border-[#0F4C5C]/20',
  TUTOR: 'bg-[#EEF2FF] text-[#3730A3] border-[#3730A3]/20',
  STUDENT: 'bg-[#ECFDF5] text-[#047857] border-[#047857]/20',
  ADMIN: 'bg-[#F1F5F9] text-[#334155] border-[#334155]/20',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ name, src, size = 'md', role, className }: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className={cn(
          'rounded-full object-cover border border-border-subtle shrink-0',
          sizeClasses[size],
          className,
        )}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={cn(
        'rounded-full border flex items-center justify-center font-semibold shrink-0 select-none',
        role ? roleColors[role] : 'bg-brand-100 text-brand-700 border-brand-700/15',
        sizeClasses[size],
        className,
      )}
    >
      {getInitials(name)}
    </div>
  );
}
