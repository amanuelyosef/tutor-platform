import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  showCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, helperText, error, showCount = false, maxLength, className, id, value, defaultValue, rows = 3, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;

  const currentLength =
    typeof value === 'string'
      ? value.length
      : typeof defaultValue === 'string'
        ? defaultValue.length
        : 0;

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-text-primary"
        >
          {label}
          {props.required && <span className="text-status-danger ml-0.5">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        aria-invalid={Boolean(error)}
        className={cn(
          'w-full min-w-0 rounded-lg border bg-surface-card px-3 py-2.5 text-sm text-text-primary placeholder:text-slate-400 transition-colors resize-y',
          'focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:opacity-70 disabled:cursor-not-allowed',
          error
            ? 'border-status-danger focus:ring-status-danger/20'
            : 'border-border-subtle focus:border-brand-700 focus:ring-brand-700/20',
          className,
        )}
        {...props}
      />
      {(error || helperText || showCount) && (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {error ? (
              <p className="text-xs font-medium text-status-danger" role="alert">
                {error}
              </p>
            ) : (
              helperText && <p className="text-xs text-text-secondary">{helperText}</p>
            )}
          </div>
          {showCount && (
            <span className="text-xs text-text-secondary tabular-nums shrink-0">
              {currentLength}
              {maxLength !== undefined ? ` / ${maxLength}` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
