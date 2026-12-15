import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Loader2, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../lib/i18n';
import { formatMoney } from '../../lib/money';

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
};

const buttonStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-accent text-white hover:bg-accent-ink active:bg-accent-ink disabled:bg-accent/40',
  secondary: 'bg-white text-ink border border-line hover:border-ink/40 hover:bg-sand-50 disabled:text-ink-faint',
  ghost: 'bg-transparent text-ink hover:bg-sand-100 disabled:text-ink-faint',
  danger: 'bg-white text-danger border border-danger/30 hover:bg-red-50',
};

const buttonSizes: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3.5 text-[13px]',
  md: 'h-11 px-5 text-[13.5px]',
  lg: 'h-12 px-6 text-[14.5px]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, fullWidth, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed',
        buttonStyles[variant],
        buttonSizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : null}
      {children}
    </button>
  );
});

export function LinkButton({
  to,
  children,
  variant = 'primary',
  size = 'md',
  className,
  state,
}: {
  to: string;
  children: ReactNode;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  state?: unknown;
}) {
  return (
    <Link
      to={to}
      state={state}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150',
        buttonStyles[variant ?? 'primary'],
        buttonSizes[size ?? 'md'],
        className,
      )}
    >
      {children}
    </Link>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return <input ref={ref} className={cx('field', invalid && 'border-danger/60', className)} {...rest} />;
  },
);

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1.5 text-[12.5px] text-danger">{children}</p>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden="true" />;
}

export function ProductCardSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-white/60 px-6 py-14 text-center">
      {icon ? <div className="mb-4 text-ink-faint">{icon}</div> : null}
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {body ? <p className="mt-2 max-w-sm text-sm leading-6 text-ink-muted">{body}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-danger/20 bg-red-50/50 px-6 py-10 text-center">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {body ? <p className="mt-2 text-sm text-ink-muted">{body}</p> : null}
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}

export function Stars({ value, size = 14, showValue }: { value: number; size?: number; showValue?: boolean }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${value} / 5`}>
      <span className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((index) => {
          const filled = rounded >= index;
          const half = !filled && rounded >= index - 0.5;
          return (
            <span key={index} className="relative inline-flex">
              <Star size={size} className="text-sand-300" fill="currentColor" strokeWidth={0} />
              {(filled || half) && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: filled ? '100%' : '50%' }}
                >
                  <Star size={size} className="text-ink" fill="currentColor" strokeWidth={0} />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showValue ? <span className="text-[12.5px] text-ink-muted">{value.toFixed(1)}</span> : null}
    </span>
  );
}

export function Price({
  value,
  compareAt,
  size = 'md',
}: {
  value: string;
  compareAt?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const { locale } = useI18n();
  const sizes = { sm: 'text-[13.5px]', md: 'text-[15px]', lg: 'text-[27px] leading-none tracking-tightest' } as const;
  return (
    <span className="inline-flex items-baseline gap-2">
      <bdi className={cx('font-semibold text-ink', sizes[size])}>{formatMoney(value, locale)}</bdi>
      {compareAt ? (
        <bdi className="text-[13px] text-ink-faint line-through">{formatMoney(compareAt, locale)}</bdi>
      ) : null}
    </span>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'sale' | 'success' | 'muted' }) {
  const tones = {
    neutral: 'bg-ink text-white',
    sale: 'bg-accent text-white',
    success: 'bg-olive-light text-olive',
    muted: 'bg-sand-200 text-ink-soft',
  } as const;
  return (
    <span className={cx('inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide', tones[tone])}>
      {children}
    </span>
  );
}

export function QuantityStepper({
  value,
  min = 1,
  max = 20,
  onChange,
  disabled,
}: {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cx('inline-flex h-11 items-center rounded-xl border border-sand-300 bg-white', disabled && 'opacity-50')}>
      <button
        type="button"
        className="flex h-full w-10 items-center justify-center text-lg text-ink-soft transition hover:text-ink disabled:text-ink-faint"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label="decrease"
      >
        −
      </button>
      <span className="w-8 text-center text-sm font-medium tabular-nums">{value}</span>
      <button
        type="button"
        className="flex h-full w-10 items-center justify-center text-lg text-ink-soft transition hover:text-ink disabled:text-ink-faint"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label="increase"
      >
        +
      </button>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const { t } = useI18n();
  if (totalPages <= 1) return null;

  return (
    <nav className="mt-10 flex items-center justify-center gap-3" aria-label="pagination">
      <Button variant="secondary" size="sm" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        {t('common.previous')}
      </Button>
      <span className="text-[13px] text-ink-muted">{t('common.page', { page, total: totalPages })}</span>
      <Button variant="secondary" size="sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
        {t('common.next')}
      </Button>
    </nav>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-muted">
      <Loader2 size={18} className="animate-spin" />
      {label}
    </div>
  );
}
