import { cn } from '../../lib/utils';

/** The MindMate mark: a crescent moon holding a leaf, drawn inline (no image request). */
export function LogoMark({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className={cn('shrink-0', className)}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="20" cy="20" r="19" fill="var(--primary-quiet)" />
      <path
        d="M27.5 12.4a9.6 9.6 0 1 0 0 15.2 7.6 7.6 0 0 1 0-15.2Z"
        fill="var(--primary)"
        opacity="0.9"
      />
      <path
        d="M14.6 24.6c0-3.2 2.4-5.6 5.8-5.9-.2 3.4-2.4 5.7-5.8 5.9Z"
        fill="var(--accent)"
      />
      <path d="M15.1 25.1c1.3-1.4 2.7-2.5 4.3-3.3" stroke="var(--surface)" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="30.5" cy="10.5" r="1.1" fill="var(--highlight)" />
      <circle cx="33" cy="15.5" r="0.8" fill="var(--highlight)" opacity="0.75" />
    </svg>
  );
}

export function Logo({
  className,
  size = 36,
  showTagline = false,
  as = 'div',
}: {
  className?: string;
  size?: number;
  showTagline?: boolean;
  as?: 'div' | 'span';
}) {
  const Tag = as;
  return (
    <Tag className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="font-display text-[1.05rem] font-semibold tracking-tight text-ink">
          MindMate <span className="text-primary">AI</span>
        </span>
        {showTagline ? (
          <span className="text-xs text-subtle">Your pace. Your space. Your progress.</span>
        ) : null}
      </span>
    </Tag>
  );
}
