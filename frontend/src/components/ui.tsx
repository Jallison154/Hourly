import type { ComponentType, ReactNode, SVGProps } from 'react'

/**
 * Small layout kit shared by every page. Colors come from the design tokens in
 * index.css, so nothing here needs dark: variants.
 */

type Icon = ComponentType<SVGProps<SVGSVGElement>>

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

/** Page wrapper: canvas background, bottom-nav clearance, centered column. */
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
    <div className="page-with-nav min-h-dvh bg-canvas">
      <div className={cx('mx-auto px-4 pt-5 sm:px-6 sm:pt-8', max, className)}>{children}</div>
    </div>
  )
}

/** Title row at the top of a page, with an optional back link area and actions. */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-muted sm:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Card({
  children,
  className,
  padding = 'md',
  as: As = 'section',
}: {
  children: ReactNode
  className?: string
  padding?: 'none' | 'sm' | 'md' | 'lg'
  as?: 'section' | 'div' | 'article'
}) {
  const pad = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' }[padding]
  return (
    <As className={cx('rounded-card border border-line bg-surface shadow-card', pad, className)}>
      {children}
    </As>
  )
}

/** Heading inside a card, with optional description and trailing action. */
export function CardHeader({
  title,
  description,
  action,
  icon: IconCmp,
}: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  icon?: Icon
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        {IconCmp && (
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
            <IconCmp className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

const TONE_SOFT: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-muted',
  accent: 'bg-accent-soft text-accent-ink',
  success: 'bg-success-soft text-success-ink',
  warning: 'bg-warning-soft text-warning-ink',
  danger: 'bg-danger-soft text-danger-ink',
  info: 'bg-info-soft text-info-ink',
}

const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-ink-subtle',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
}

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  pulse = false,
  className,
}: {
  children: ReactNode
  tone?: Tone
  dot?: boolean
  pulse?: boolean
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        TONE_SOFT[tone],
        className
      )}
    >
      {dot && <span className={cx('h-1.5 w-1.5 rounded-full', TONE_DOT[tone], pulse && 'animate-pulse')} aria-hidden />}
      {children}
    </span>
  )
}

/** A labelled number. `emphasis` makes it the hero figure of a group. */
export function Stat({
  label,
  value,
  hint,
  tone,
  emphasis = false,
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: Tone
  emphasis?: boolean
  className?: string
}) {
  const valueColor = tone && tone !== 'neutral' ? TONE_SOFT[tone].split(' ')[1] : 'text-ink'
  return (
    <div className={cx('min-w-0', className)}>
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p
        className={cx(
          'tabular mt-1 truncate font-display font-bold tracking-tight',
          emphasis ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-2xl',
          valueColor
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-ink-subtle">{hint}</p>}
    </div>
  )
}

/** Stat inside its own tile; use in grids. */
export function StatTile(props: Parameters<typeof Stat>[0] & { icon?: Icon }) {
  const { icon: IconCmp, ...rest } = props
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      {IconCmp && <IconCmp className="mb-2 h-5 w-5 text-brand" aria-hidden />}
      <Stat {...rest} />
    </div>
  )
}

export function EmptyState({
  icon: IconCmp,
  title,
  description,
  action,
}: {
  icon?: Icon
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {IconCmp && (
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-ink-subtle">
          <IconCmp className="h-6 w-6" aria-hidden />
        </span>
      )}
      <p className="font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center gap-3 text-ink-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden />
      {label}
    </div>
  )
}

/** Inline message box for errors, warnings and notes. */
export function Notice({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: Exclude<Tone, 'neutral' | 'accent'>
  title?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('rounded-xl px-4 py-3 text-sm', TONE_SOFT[tone], className)} role={tone === 'danger' ? 'alert' : undefined}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? 'mt-0.5' : undefined}>{children}</div>}
    </div>
  )
}

/** Segmented toggle for 2–4 options. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: ReactNode }>
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-surface-2 p-1">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'min-h-[36px] rounded-lg px-3.5 text-sm font-semibold transition-colors',
              active ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** A row in a settings-style list: icon, label/description, trailing control or chevron. */
export function ListRow({
  icon: IconCmp,
  title,
  description,
  trailing,
}: {
  icon?: Icon
  title: ReactNode
  description?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 px-4 py-3">
      {IconCmp && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink-muted">
          <IconCmp className="h-5 w-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{title}</p>
        {description && <p className="text-sm text-ink-muted">{description}</p>}
      </div>
      {trailing}
    </div>
  )
}
