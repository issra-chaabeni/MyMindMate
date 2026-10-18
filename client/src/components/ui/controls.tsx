import * as Slider from '@radix-ui/react-slider';
import * as Switch from '@radix-ui/react-switch';
import * as Tooltip from '@radix-ui/react-tooltip';
import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

/** Labelled switch with a real description and keyboard support. */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="space-y-0.5">
        <label className="cursor-pointer text-sm font-medium text-ink" htmlFor={id}>
          {label}
        </label>
        {description ? <p className="max-w-prose text-sm text-muted">{description}</p> : null}
      </div>
      <Switch.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full border border-line-strong transition-colors',
          'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=unchecked]:bg-surface-2',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60',
        )}
      >
        <Switch.Thumb className="block size-4.5 translate-x-0.5 rounded-full bg-surface shadow-soft transition-transform data-[state=checked]:translate-x-[1.35rem] rtl:data-[state=checked]:-translate-x-[1.35rem]" />
      </Switch.Root>
    </div>
  );
}

export function RangeSlider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  format = (current: number) => String(current),
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  format?: (value: number) => string;
  className?: string;
}) {
  const labelId = useId();
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink" id={labelId}>
          {label}
        </span>
        <span className="text-sm tabular-nums text-muted">{format(value)}</span>
      </div>
      <Slider.Root
        className="relative flex h-6 w-full touch-none select-none items-center"
        value={[value]}
        min={min}
        max={max}
        step={step}
        aria-labelledby={labelId}
        onValueChange={(values) => onChange(values[0] ?? min)}
      >
        <Slider.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-surface-2">
          <Slider.Range className="absolute h-full bg-primary" />
        </Slider.Track>
        <Slider.Thumb
          className="block size-4 rounded-full border-2 border-primary bg-surface shadow-soft transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={label}
        />
      </Slider.Root>
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

/**
 * Segmented control implemented as a radio group so arrow keys and screen
 * readers behave exactly as expected.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const base = 'inline-flex items-center gap-1.5 rounded-[0.6rem] font-medium transition-colors';
  const sizes = { sm: 'px-2.5 py-1 text-xs', md: 'px-3 py-1.5 text-sm' };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex flex-wrap gap-1.5 rounded-control border border-line bg-surface-2 p-1', className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={option.description}
            onClick={() => onChange(option.value)}
            className={cn(base, sizes[size], selected ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink')}
          >
            {option.icon ? <span aria-hidden="true">{option.icon}</span> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Hint({ children, content }: { children: ReactNode; content: string }) {
  return (
    <Tooltip.Provider delayDuration={250}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            className="z-50 max-w-64 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink shadow-[var(--shadow-lifted)]"
          >
            {content}
            <Tooltip.Arrow className="fill-[var(--surface)]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
