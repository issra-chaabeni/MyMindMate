import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../../lib/utils';

const buttonStyles = cva(
  'inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors ' +
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
    'disabled:cursor-not-allowed disabled:opacity-55',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-soft',
        soft: 'bg-primary-quiet text-ink hover:bg-primary-soft/60',
        outline: 'border border-line-strong bg-surface text-ink hover:bg-surface-2',
        ghost: 'text-muted hover:bg-surface-2 hover:text-ink',
        accent: 'bg-accent-quiet text-ink hover:bg-accent/40',
        danger: 'bg-danger text-white hover:opacity-90',
        quiet: 'text-subtle hover:text-ink',
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-11 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        icon: 'size-10',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'primary', size: 'md', block: false },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonStyles> {
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, block, loading, icon, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(buttonStyles({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export interface LinkButtonProps extends LinkProps, VariantProps<typeof buttonStyles> {
  icon?: ReactNode;
  external?: boolean;
}

export function LinkButton({ className, variant, size, block, icon, children, ...props }: LinkButtonProps) {
  const classes = cn(buttonStyles({ variant, size, block }), className);
  if (props.to.toString().startsWith('http')) {
    return (
      <a className={classes} href={props.to.toString()} rel="noopener noreferrer" target="_blank">
        {icon}
        {children}
      </a>
    );
  }
  return (
    <Link className={classes} {...props}>
      {icon}
      {children}
    </Link>
  );
}

/** Square, label-free buttons keep their accessible name through `label`. */
export function IconButton({
  label,
  className,
  variant = 'ghost',
  size = 'icon',
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      aria-label={label}
      title={label}
      className={cn('shrink-0', className)}
      variant={variant}
      size={size}
      {...props}
    />
  );
}

export { buttonStyles };
