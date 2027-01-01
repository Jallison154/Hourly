/**
 * Shared Okami UI primitives. Every page builds from these so the app has one look.
 * Colours come only from okami-* tokens, which switch for dark mode in index.css,
 * so nothing here needs `dark:` variants.
 */
import { forwardRef, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRightIcon } from '@heroicons/react/20/solid'

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}
export { cx }

/* ---------- Layout ---------- */

export function Page({
  children,
  width = 'md',
  className,
}: {
  children: ReactNode
  width?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}) {
  const max = { sm: 'max-w-xl', md: 'max-w-3xl', lg: 'max-w-5xl', xl: 'max-w-7xl' }[width]
  return (
    <div className={cx('mx-auto w-full px-4 pt-5 page-with-nav sm:px-6 sm:pt-8', max, className)}>
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
}) {
  return (
    <header className="mb-5 sm:mb-6">
      {back && (
        <Link
          to={back.to}
          className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-okami-muted hover:text-okami-text"
        >
          <span aria-hidden>‹</span> {back.label}
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-okami-text sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-okami-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('mb-6', className)}>
      {(title || action) && (
        <div className="mb-2 flex items-center justify-between gap-3 px-1">
          {title && <SectionLabel>{title}</SectionLabel>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="text-xs font-semibold uppercase tracking-wider text-okami-muted">{children}</h2>
}

/* ---------- Surfaces ---------- */

export function Card({
  children,
  className,
  padded = true,
  as: Tag = 'div',
}: {
  children: ReactNode
  className?: string
  padded?: boolean
  as?: 'div' | 'section' | 'article' | 'li'
}) {
  return (
    <Tag
      className={cx(
        'rounded-panel border border-okami-border bg-okami-panel shadow-panel',
        padded && 'p-4 sm:p-5',
        className
      )}
    >
      {children}
    </Tag>
  )
}

/** Key/value number tile. `size="hero"` for the one number a screen is about. */
export function Stat({
  label,
  value,
  hint,
  tone = 'default',
  size = 'md',
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'muted'
  size?: 'sm' | 'md' | 'lg' | 'hero'
  className?: string
}) {
  const toneClass = {
    default: 'text-okami-text',
    accent: 'text-okami-accent',
    success: 'text-okami-success',
    warning: 'text-okami-warning',
    danger: 'text-okami-danger',
    muted: 'text-okami-muted',
  }[tone]
  const sizeClass = {
    sm: 'text-base',
    md: 'text-xl',
    lg: 'text-2xl sm:text-3xl',
    hero: 'font-display text-5xl sm:text-6xl tracking-tight',
  }[size]
  return (
    <div className={cx('min-w-0', className)}>
      <p className="text-xs font-medium text-okami-muted">{label}</p>
      <p className={cx('mt-0.5 font-semibold tabular', sizeClass, toneClass)}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-okami-muted">{hint}</p>}
    </div>
  )
}

/** Grid of stats separated by hairlines, inside one card. */
export function StatGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const colClass = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[cols]
  return <div className={cx('grid gap-x-4 gap-y-4', colClass)}>{children}</div>
}

/* ---------- Lists ---------- */

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card padded={false} className={cx('overflow-hidden', className)}>
      <ul className="divide-y divide-okami-border">{children}</ul>
    </Card>
  )
}

/** One row in a List. Pass `to` for a navigating row (shows a chevron) or `onClick`. */
export function ListRow({
  icon,
  title,
  subtitle,
  trailing,
  to,
  onClick,
  tone = 'default',
}: {
  icon?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  to?: string
  onClick?: () => void
  tone?: 'default' | 'danger'
}) {
  const inner = (
    <>
      {icon && (
        <span
          className={cx(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            tone === 'danger' ? 'bg-okami-danger/10 text-okami-danger' : 'bg-okami-accent/10 text-okami-accent'
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate font-medium', tone === 'danger' ? 'text-okami-danger' : 'text-okami-text')}>
          {title}
        </span>
        {subtitle && <span className="block truncate text-sm text-okami-muted">{subtitle}</span>}
      </span>
      {trailing && <span className="shrink-0 text-sm text-okami-muted">{trailing}</span>}
      {(to || onClick) && <ChevronRightIcon className="h-5 w-5 shrink-0 text-okami-muted/70" aria-hidden />}
    </>
  )
  const rowClass = 'flex w-full items-center gap-3 px-4 py-3 text-left'
  const interactive = 'transition-colors hover:bg-okami-subtle focus-visible:bg-okami-subtle focus:outline-none'
  if (to) {
    return (
      <li>
        <Link to={to} className={cx(rowClass, interactive)}>
          {inner}
        </Link>
      </li>
    )
  }
  if (onClick) {
    return (
      <li>
        <button type="button" onClick={onClick} className={cx(rowClass, interactive)}>
          {inner}
        </button>
      </li>
    )
  }
  return <li className={rowClass}>{inner}</li>
}

/* ---------- Status ---------- */

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
}: {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
  dot?: boolean
}) {
  const toneClass = {
    neutral: 'bg-okami-subtle text-okami-muted',
    accent: 'bg-okami-accent/10 text-okami-accent',
    success: 'bg-okami-success/10 text-okami-success',
    warning: 'bg-okami-warning/15 text-okami-warning',
    danger: 'bg-okami-danger/10 text-okami-danger',
  }[tone]
  const dotClass = {
    neutral: 'bg-okami-muted',
    accent: 'bg-okami-accent',
    success: 'bg-okami-success',
    warning: 'bg-okami-warning',
    danger: 'bg-okami-danger',
  }[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', toneClass)}>
      {dot && <span className={cx('h-1.5 w-1.5 rounded-full', dotClass)} aria-hidden />}
      {children}
    </span>
  )
}

export function Notice({
  children,
  tone = 'neutral',
  title,
  className,
}: {
  children: ReactNode
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
  title?: ReactNode
  className?: string
}) {
  const toneClass = {
    neutral: 'border-okami-border bg-okami-subtle text-okami-muted',
    success: 'border-okami-success/30 bg-okami-success/10 text-okami-success',
    warning: 'border-okami-warning/30 bg-okami-warning/10 text-okami-warning',
    danger: 'border-okami-danger/30 bg-okami-danger/10 text-okami-danger',
  }[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={cx('rounded-xl border px-4 py-3 text-sm', toneClass, className)}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-0.5' : undefined}>{children}</div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 text-okami-muted">{icon}</div>}
      <p className="font-semibold text-okami-text">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-okami-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Placeholder blocks shown while a screen loads, instead of a bare "Loading…". */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-lg bg-okami-subtle', className)} aria-hidden />
}

export function PageSkeleton() {
  return (
    <Page>
      <div role="status" aria-label="Loading">
        <Skeleton className="mb-2 h-8 w-40" />
        <Skeleton className="mb-6 h-4 w-56" />
        <Skeleton className="mb-4 h-40 w-full rounded-panel" />
        <Skeleton className="mb-4 h-24 w-full rounded-panel" />
        <Skeleton className="h-24 w-full rounded-panel" />
      </div>
    </Page>
  )
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center gap-3 text-okami-muted" role="status">
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-okami-border border-t-okami-accent"
        aria-hidden
      />
      {label}
    </div>
  )
}

/* ---------- Forms ---------- */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  htmlFor?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-okami-text">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-sm text-okami-danger">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-okami-muted">{hint}</p>
      )}
    </div>
  )
}

const controlClass =
  'block w-full rounded-xl border border-okami-border bg-okami-panel px-3.5 py-2.5 text-okami-text ' +
  'placeholder:text-okami-muted/70 shadow-sm transition-colors ' +
  'focus:border-okami-accent focus:outline-none focus:ring-2 focus:ring-okami-accent/30 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref
) {
  return <input ref={ref} className={cx(controlClass, className)} {...rest} />
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref
) {
  return (
    <select ref={ref} className={cx(controlClass, 'select-chevron pr-9', className)} {...rest}>
      {children}
    </select>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(controlClass, 'min-h-[88px]', className)} {...rest} />
  }
)

/** iOS-style on/off switch backed by a checkbox. */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
}) {
  return (
    <label className={cx('flex items-center justify-between gap-4', disabled ? 'opacity-60' : 'cursor-pointer')}>
      <span className="min-w-0">
        <span className="block font-medium text-okami-text">{label}</span>
        {description && <span className="block text-sm text-okami-muted">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="h-7 w-12 rounded-full bg-okami-border transition-colors peer-checked:bg-okami-accent peer-focus-visible:ring-2 peer-focus-visible:ring-okami-accent/40" />
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

/** Segmented control for 2–4 options. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T
  onChange: (next: T) => void
  options: Array<{ value: T; label: ReactNode }>
  ariaLabel: string
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex w-full rounded-xl bg-okami-subtle p-1">
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cx(
              'flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors',
              active ? 'bg-okami-panel text-okami-text shadow-sm' : 'text-okami-muted hover:text-okami-text'
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
