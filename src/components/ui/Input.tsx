import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftAddon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, leftAddon, rightElement, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-text-primary"
        >
          {label}
          {props.required && <span className="text-status-danger ml-0.5">*</span>}
        </label>
      )}
      <div
        className={cn(
          'flex items-stretch rounded-lg border bg-surface-card transition-colors overflow-hidden',
          error
            ? 'border-status-danger focus-within:ring-2 focus-within:ring-status-danger/20'
            : 'border-border-subtle focus-within:border-brand-700 focus-within:ring-2 focus-within:ring-brand-700/20',
          props.disabled && 'bg-slate-50 opacity-70',
        )}
      >
        {leftAddon && (
          <div className="flex items-center px-3 bg-slate-50 border-r border-border-subtle text-sm font-medium text-text-secondary select-none shrink-0">
            {leftAddon}
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'w-full min-w-0 bg-transparent px-3 py-2.5 text-sm text-text-primary placeholder:text-slate-400',
            'focus:outline-none disabled:cursor-not-allowed',
            className,
          )}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {rightElement && (
          <div className="flex items-center pr-2.5 shrink-0">{rightElement}</div>
        )}
      </div>
      {error ? (
        <p className="text-xs font-medium text-status-danger" role="alert">
          {error}
        </p>
      ) : (
        helperText && <p className="text-xs text-text-secondary">{helperText}</p>
      )}
    </div>
  );
});
