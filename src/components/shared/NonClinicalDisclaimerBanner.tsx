import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { NON_CLINICAL_OBSERVATION_DISCLAIMER } from '@/services/interfaces/progressService';

export interface NonClinicalDisclaimerBannerProps {
  className?: string;
  compact?: boolean;
}

/**
 * Mandatory non-dismissible safeguarding disclaimer clarifying that classroom
 * engagement indicators are strictly educational observations, never clinical diagnoses (FR-032).
 */
export function NonClinicalDisclaimerBanner({
  className,
  compact = false,
}: NonClinicalDisclaimerBannerProps) {
  return (
    <div
      role="note"
      aria-label="Non-clinical educational observation notice"
      className={cn(
        'rounded-xl border border-brand-700/20 bg-brand-50 text-brand-900 flex items-start gap-2.5',
        compact ? 'p-3' : 'p-3.5 sm:p-4',
        className,
      )}
    >
      <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5 text-brand-700 shrink-0 mt-0.5" aria-hidden="true" />
      <p className={cn('leading-relaxed text-brand-900/90', compact ? 'text-xs' : 'text-xs sm:text-sm')}>
        {NON_CLINICAL_OBSERVATION_DISCLAIMER}
      </p>
    </div>
  );
}
