import { cva, type VariantProps } from 'class-variance-authority';
import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Card, Skeleton } from './card';

const alertStyles = cva('flex items-start gap-3 rounded-control border px-4 py-3 text-sm', {
  variants: {
    tone: {
      info: 'border-line-strong bg-surface-2 text-ink',
      success: 'border-success/30 bg-success-quiet text-ink',
      warning: 'border-warning/30 bg-warning-quiet text-ink',
      danger: 'border-danger/30 bg-danger-quiet text-ink',
      accent: 'border-accent-quiet bg-accent-soft text-ink',
    },
  },
  defaultVariants: { tone: 'info' },
});

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: AlertCircle,
  accent: Info,
} as const;

export interface AlertProps extends VariantProps<typeof alertStyles> {
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  icon?: ReactNode;
  role?: 'status' | 'alert';
}

export function Alert({ tone = 'info', title, children, action, className, icon, role = 'status' }: AlertProps) {
  const Icon = ICONS[tone ?? 'info'];
  return (
    <div className={cn(alertStyles({ tone }), className)} role={role}>
      <span aria-hidden="true" className="mt-0.5 shrink-0">
        {icon ?? <Icon className="size-4" />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className="text-[0.92em] text-muted">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm text-muted', className)} role="status">
      <Loader2 aria-hidden className="size-4 animate-spin" />
      <span>{label}</span>
    </span>
  );
}

/** Full-page loading state that mirrors the final layout instead of jumping. */
export function LoadingPage({ label = 'One moment…' }: { label?: string }) {
  return (
    <div className="space-y-5" role="status" aria-label={label}>
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="space-y-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </Card>
        <Card>
          <div className="space-y-3">
            <Skeleton className="h-5 w-1/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </Card>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/**
 * Error state that always offers a retry. Load failures are shown honestly -
 * the interface never claims something succeeded when it did not.
 */
export function ErrorState({
  title = 'We could not load this',
  description,
  onRetry,
  retryLabel = 'Try again',
  className,
}: {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <Card className={cn('border-danger/25 bg-danger-quiet', className)}>
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="mt-0.5 text-danger">
            <AlertCircle className="size-5" />
          </span>
          <div className="space-y-1">
            <p className="font-medium text-ink">{title}</p>
            {description ? <div className="text-sm text-muted">{description}</div> : null}
          </div>
        </div>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'primary',
  className,
}: {
  value: number;
  max?: number;
  label: string;
  tone?: 'primary' | 'accent' | 'success';
  className?: string;
}) {
  const percent = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  const tones = { primary: 'bg-primary', accent: 'bg-accent', success: 'bg-success' };
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', tones[tone])} style={{ width: `${percent}%` }} />
    </div>
  );
}
