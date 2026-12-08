import { forwardRef, type ReactNode } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'success'
  | 'ghost'
  | 'outline'

export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'ref' | 'children'> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  children?: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover shadow-sm focus-visible:ring-accent/40',
  secondary: 'bg-surface-2 text-ink hover:bg-surface-3 focus-visible:ring-line-strong',
  danger: 'bg-danger text-on-danger hover:brightness-110 shadow-sm focus-visible:ring-danger/40',
  success: 'bg-success text-on-success hover:brightness-110 shadow-sm focus-visible:ring-success/40',
  ghost: 'bg-transparent text-accent-ink hover:bg-accent-soft focus-visible:ring-accent/30',
  outline: 'bg-surface text-ink border border-line hover:bg-surface-2 focus-visible:ring-line-strong',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-sm rounded-lg gap-1.5',
  md: 'min-h-[44px] px-4 py-2.5 text-[15px] rounded-xl gap-2',
  lg: 'min-h-[56px] px-6 py-3.5 text-base sm:text-lg rounded-2xl gap-2',
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    leftIcon,
    rightIcon,
    disabled,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading
  const base =
    'inline-flex items-center justify-center font-semibold transition-[background-color,filter,color] select-none ' +
    'focus:outline-none focus-visible:ring-4 ' +
    'disabled:opacity-50 disabled:cursor-not-allowed'

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.1 }}
      className={[base, VARIANT_CLASSES[variant], SIZE_CLASSES[size], fullWidth ? 'w-full' : '', className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      ) : (
        leftIcon && <span className="flex-shrink-0">{leftIcon}</span>
      )}
      {children != null && <span>{children}</span>}
      {!loading && rightIcon && <span className="flex-shrink-0">{rightIcon}</span>}
    </motion.button>
  )
})

export default Button
