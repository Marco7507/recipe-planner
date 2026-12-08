import clsx from 'clsx'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link } from 'react-router'

/**
 * The one place a button's look is decided. Every variant keeps a 44 px target,
 * a visible focus ring, a hover state on pointer devices and a small press
 * response — none of which should have to be remembered at each call site.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft'
export type ButtonSize = 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-ink shadow-sm hover:bg-accent-hover active:bg-accent-hover disabled:hover:bg-accent',
  secondary:
    'border border-line bg-surface-raised text-ink hover:border-line-strong hover:bg-surface-sunken',
  soft: 'bg-accent-soft text-accent-soft-ink hover:brightness-95',
  ghost: 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
  danger: 'bg-danger-soft text-danger hover:brightness-95',
}

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-13 px-5 text-base',
}

interface ButtonAppearance {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly icon?: ReactNode
  readonly fullWidth?: boolean
}

interface ButtonProps extends ComponentPropsWithoutRef<'button'>, ButtonAppearance {}

interface ButtonLinkProps extends ComponentPropsWithoutRef<typeof Link>, ButtonAppearance {}

function buttonClass({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className,
}: ButtonAppearance & { readonly className?: string | undefined }): string {
  return clsx(
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium',
    'active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
    VARIANTS[variant],
    SIZES[size],
    fullWidth && 'w-full',
    className,
  )
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  fullWidth = false,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={buttonClass({ variant, size, fullWidth, className })}
    >
      {icon}
      {children}
    </button>
  )
}

/** Navigation that looks like a button but keeps a single, native link. */
export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  icon,
  fullWidth = false,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link {...rest} className={buttonClass({ variant, size, fullWidth, className })}>
      {icon}
      {children}
    </Link>
  )
}

interface IconButtonProps extends ComponentPropsWithoutRef<'button'> {
  /** Required: an icon alone says nothing to a screen reader. */
  readonly label: string
  readonly variant?: ButtonVariant
  readonly children: ReactNode
}

export function IconButton({
  label,
  variant = 'ghost',
  className,
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={clsx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full',
        'active:scale-90 disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </button>
  )
}
