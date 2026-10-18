import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

const cardStyles = cva('rounded-card border border-line bg-surface', {
  variants: {
    padding: { none: 'p-0', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' },
    tone: {
      default: 'shadow-[var(--shadow-soft)]',
      flat: '',
      quiet: 'bg-surface-2',
      accent: 'bg-accent-soft border-accent-quiet',
      primary: 'bg-primary-quiet border-primary-soft/40',
    },
    interactive: { true: 'mm-focus-card hover:border-primary-soft', false: '' },
  },
  defaultVariants: { padding: 'md', tone: 'default', interactive: false },
});

export interface CardProps extends VariantProps<typeof cardStyles> {
  className?: string;
  children: ReactNode;
  as?: 'div' | 'section' | 'article' | 'li' | 'aside';
  id?: string;
}

export function Card({ className, padding, tone, interactive, children, as: Tag = 'div', id }: CardProps) {
  return (
    <Tag id={id} className={cn(cardStyles({ padding, tone, interactive }), className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  description,
  icon,
  action,
  className,
  level = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  level?: 2 | 3 | 4;
}) {
  const Heading = (level === 2 ? 'h2' : level === 3 ? 'h3' : 'h4') as 'h2';
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span aria-hidden="true" className="mt-0.5 rounded-xl bg-primary-quiet p-2 text-primary">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 space-y-1">
          <Heading className="text-base font-semibold text-ink sm:text-lg">{title}</Heading>
          {description ? <div className="text-sm text-muted">{description}</div> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

const badgeStyles = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'border-line-strong bg-surface-2 text-muted',
        primary: 'border-primary-soft/50 bg-primary-quiet text-ink',
        accent: 'border-accent-quiet bg-accent-soft text-ink',
        highlight: 'border-highlight/40 bg-highlight-quiet text-ink',
        danger: 'border-danger/30 bg-danger-quiet text-danger',
        warning: 'border-warning/30 bg-warning-quiet text-warning',
        success: 'border-success/30 bg-success-quiet text-success',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps extends VariantProps<typeof badgeStyles> {
  className?: string;
  children: ReactNode;
  icon?: ReactNode;
}

export function Badge({ tone, className, children, icon }: BadgeProps) {
  return (
    <span className={cn(badgeStyles({ tone }), className)}>
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('mm-skeleton block rounded-lg', className)} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <Card>
      <div className="space-y-3">
        <Skeleton className="h-5 w-1/3" />
        {Array.from({ length: lines }).map((_, index) => (
          <Skeleton key={index} className={cn('h-4', index === lines - 1 ? 'w-2/3' : 'w-full')} />
        ))}
      </div>
    </Card>
  );
}

/**
 * Empty states explain what would appear here and offer the one action that
 * makes sense next, instead of showing an empty box or a zero-filled chart.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  tone = 'neutral',
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  tone?: 'neutral' | 'quiet';
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-10 text-center',
        tone === 'quiet' ? 'bg-transparent' : 'bg-surface-2/60',
        className,
      )}
    >
      {icon ? (
        <span aria-hidden="true" className="rounded-2xl bg-primary-quiet p-3 text-primary">
          {icon}
        </span>
      ) : null}
      <div className="space-y-1">
        <p className="font-display text-base font-semibold text-ink">{title}</p>
        {description ? <p className="mx-auto max-w-md text-sm text-muted">{description}</p> : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
