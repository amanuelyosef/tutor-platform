import { Star } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface StarRatingInputProps {
  label: string;
  value: number;
  onChange?: (nextValue: number) => void;
  readOnly?: boolean;
  helperText?: string;
  size?: 'sm' | 'md';
}

const SCALE_VALUES = [1, 2, 3, 4, 5] as const;

export function StarRatingInput({
  label,
  value,
  onChange,
  readOnly = false,
  helperText,
  size = 'md',
}: StarRatingInputProps) {
  const starSizeClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs sm:text-sm font-medium text-text-primary">{label}</span>

        <div
          className="inline-flex items-center gap-1"
          role={readOnly ? undefined : 'radiogroup'}
          aria-label={label}
        >
          {SCALE_VALUES.map((score) => {
            const active = score <= Math.round(value);
            if (readOnly) {
              return (
                <span key={score} className="inline-flex items-center justify-center p-0.5">
                  <Star
                    className={cn(
                      starSizeClass,
                      active
                        ? 'fill-accent-500 text-accent-500'
                        : 'fill-transparent text-slate-300',
                    )}
                    aria-hidden="true"
                  />
                </span>
              );
            }

            return (
              <button
                key={score}
                type="button"
                role="radio"
                aria-checked={value === score}
                aria-label={`${label}: ${score} of 5`}
                onClick={() => onChange?.(score)}
                className={cn(
                  'inline-flex items-center justify-center rounded-lg p-1 transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/40',
                  active
                    ? 'text-accent-500 hover:bg-accent-100/60'
                    : 'text-slate-300 hover:text-accent-500 hover:bg-slate-100',
                )}
              >
                <Star
                  className={cn(
                    starSizeClass,
                    active ? 'fill-accent-500 text-accent-500' : 'fill-transparent',
                  )}
                  aria-hidden="true"
                />
              </button>
            );
          })}
          <span className="ml-1.5 min-w-[2.5rem] text-right text-xs font-semibold tabular-nums text-text-secondary">
            {Number.isInteger(value) ? value : value.toFixed(1)} / 5
          </span>
        </div>
      </div>

      {helperText && <p className="text-[11px] text-text-secondary leading-snug">{helperText}</p>}
    </div>
  );
}
