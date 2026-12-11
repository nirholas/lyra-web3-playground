/**
 * Button classes shared by <Button>, <ButtonLink> and anything that needs to
 * look like a button without being one (a card's call to action, for example).
 */

import { cn } from '../utils/helpers';

export type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type Size = 'sm' | 'md';

const base =
  'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150 select-none ' +
  'disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap';

const variants: Record<Variant, string> = {
  primary: 'bg-s-accent text-s-accent-ink hover:bg-s-accent/90 active:bg-s-accent/80',
  secondary: 'bg-s-panel text-s-text border border-s-line hover:bg-s-raised hover:border-s-line-strong active:bg-s-sunken',
  ghost: 'text-s-muted hover:text-s-text hover:bg-s-raised active:bg-s-sunken',
  danger: 'bg-s-panel text-s-err border border-s-line hover:border-s-err/60 hover:bg-s-err/10',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-[13px]',
  md: 'h-9 px-3.5 text-sm',
};

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}
