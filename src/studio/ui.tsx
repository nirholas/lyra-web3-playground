/**
 * Studio UI primitives. Pages compose these instead of styling buttons and
 * cards ad hoc, so every surface shares one look. See docs/design-standards.md.
 */

import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../utils/helpers';
import { buttonClass, type Size, type Variant } from './buttonStyles';

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }, ref) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest} />;
});

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

export function Card({
  className,
  children,
  interactive,
}: {
  className?: string;
  children: ReactNode;
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-s-line bg-s-panel',
        interactive && 'transition-colors hover:border-s-line-strong hover:bg-s-raised/60',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'err'; className?: string }) {
  const tones = {
    neutral: 'bg-s-raised text-s-muted border-s-line',
    accent: 'bg-s-accent-soft text-s-accent border-s-accent/30',
    ok: 'bg-s-ok/10 text-s-ok border-s-ok/30',
    warn: 'bg-s-warn/10 text-s-warn border-s-warn/30',
    err: 'bg-s-err/10 text-s-err border-s-err/30',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none', tones[tone], className)}>
      {children}
    </span>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className, ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-9 w-full rounded-lg border border-s-line bg-s-panel px-3 text-sm text-s-text placeholder:text-s-faint',
        'hover:border-s-line-strong focus:border-s-accent focus:outline-none focus:ring-2 focus:ring-s-accent/25',
        className
      )}
      {...rest}
    />
  );
});

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-s-line bg-s-raised px-1.5 py-0.5 font-mono text-[11px] text-s-muted">{children}</kbd>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-s-text">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-s-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[13px] font-medium text-s-muted">{children}</h2>
      {right}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-s-line px-6 py-10 text-center">
      {icon && <div className="mb-3 text-s-faint">{icon}</div>}
      <p className="text-sm font-medium text-s-text">{title}</p>
      <div className="mt-1 max-w-sm text-[13px] text-s-muted">{body}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('s-skeleton', className)} aria-hidden="true" />;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-s-line bg-s-raised p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded-md px-2.5 text-[13px] font-medium transition-colors',
            value === o.value ? 'bg-s-panel text-s-text shadow-sm' : 'text-s-muted hover:text-s-text'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full border transition-colors',
        checked ? 'border-s-accent bg-s-accent' : 'border-s-line-strong bg-s-raised hover:bg-s-line'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5'
        )}
      />
    </button>
  );
}
