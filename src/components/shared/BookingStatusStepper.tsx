import { Check, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import type { BookingStatus } from '@/types/domain';

export interface BookingStatusStepperProps {
  status: BookingStatus;
  compact?: boolean;
}

const STEPS: Array<{ key: 'REQUESTED' | 'ACCEPTED' | 'ACTIVE' | 'COMPLETED'; label: string }> = [
  { key: 'REQUESTED', label: 'Requested' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'COMPLETED', label: 'Completed' },
];

const STEP_INDEX: Record<'REQUESTED' | 'ACCEPTED' | 'ACTIVE' | 'COMPLETED', number> = {
  REQUESTED: 0,
  ACCEPTED: 1,
  ACTIVE: 2,
  COMPLETED: 3,
};

export function BookingStatusStepper({ status, compact = false }: BookingStatusStepperProps) {
  const isRejected = status === 'REJECTED';
  const isCancelled = status === 'CANCELLED';
  const isTerminalInterruption = isRejected || isCancelled;
  const activeIdx = isTerminalInterruption ? 0 : STEP_INDEX[status];

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-1.5 sm:gap-2',
        compact ? 'py-1' : 'py-2',
      )}
      aria-label={`Booking status: ${status}`}
    >
      {STEPS.map((step, index) => {
        const isDone =
          !isTerminalInterruption &&
          (status === 'COMPLETED' ? index <= activeIdx : index < activeIdx);
        const isCurrent = !isTerminalInterruption && status !== 'COMPLETED' && index === activeIdx;

        return (
          <div key={step.key} className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center justify-center rounded-full font-bold border transition-colors shrink-0',
                  compact ? 'h-5 w-5 text-[10px]' : 'h-6 w-6 text-[11px]',
                  isDone && 'bg-status-verified border-status-verified text-white',
                  isCurrent && 'bg-brand-700 border-brand-700 text-white ring-2 ring-brand-100',
                  !isDone &&
                    !isCurrent &&
                    'bg-surface-canvas border-border-subtle text-text-secondary',
                )}
              >
                {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
              </span>
              <span
                className={cn(
                  compact ? 'text-[11px]' : 'text-xs',
                  'font-semibold whitespace-nowrap',
                  isDone && 'text-emerald-800',
                  isCurrent && 'text-brand-900',
                  !isDone && !isCurrent && 'text-text-secondary',
                )}
              >
                {step.label}
              </span>
            </div>

            {index < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'h-0.5 rounded-full shrink-0',
                  compact ? 'w-3 sm:w-4' : 'w-4 sm:w-6',
                  isDone ? 'bg-status-verified' : 'bg-border-subtle',
                )}
              />
            )}
          </div>
        );
      })}

      {isRejected && (
        <Badge variant="danger" icon={<XCircle className="h-3 w-3" />} className="ml-1">
          Declined
        </Badge>
      )}
      {isCancelled && (
        <Badge variant="neutral" icon={<XCircle className="h-3 w-3" />} className="ml-1">
          Cancelled
        </Badge>
      )}
    </div>
  );
}
