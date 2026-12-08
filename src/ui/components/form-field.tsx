import clsx from 'clsx'
import type { ComponentPropsWithRef, ReactNode } from 'react'

const CONTROL =
  'min-h-12 rounded-xl border border-line bg-surface-raised px-3 outline-none focus:border-accent focus:ring-4 focus:ring-accent/12'

export function Field(props: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{props.label}</span>
      {props.children}
    </label>
  )
}

export function TextInput({ className, ...props }: ComponentPropsWithRef<'input'>) {
  return <input {...props} className={clsx(CONTROL, className)} />
}

export function SelectInput({ className, ...props }: ComponentPropsWithRef<'select'>) {
  return <select {...props} className={clsx(CONTROL, className)} />
}
