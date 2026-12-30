import type { ComponentProps, ReactNode } from 'react'
import './form.css'

interface Props extends Omit<ComponentProps<'input'>, 'onChange'> {
  name: string
  label: ReactNode
  value: string
  onChange: (value: string) => void
  hint?: ReactNode
  error?: string
}

/** A labelled text field with room for a hint and an error. */
export function TextInput({ name, label, value, onChange, hint, error, className, ...rest }: Props) {
  const described = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(' ')
  return (
    <div className={className ? `field-row ${className}` : 'field-row'}>
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={described || undefined}
        {...rest}
      />
      {hint && (
        <p className="field-hint" id={`${name}-hint`}>
          {hint}
        </p>
      )}
      <FieldError name={name} error={error} />
    </div>
  )
}

export function FieldError({ name, error }: { name: string; error?: string }) {
  if (!error) return null
  return (
    <p className="field-error" id={`${name}-error`}>
      {error}
    </p>
  )
}

/** Moves to the next field on Enter, so a phone's keyboard can run down the list. */
export function nextOnEnter(event: React.KeyboardEvent<HTMLFormElement>) {
  const from = event.target
  if (event.key !== 'Enter' || !(from instanceof HTMLInputElement) || from.type === 'radio') return
  event.preventDefault()
  const fields = [...event.currentTarget.querySelectorAll<HTMLElement>('input, select, button[type="submit"]')].filter(
    (field) => field.tabIndex >= 0 && !(field instanceof HTMLInputElement && field.type === 'radio'),
  )
  fields[fields.indexOf(from) + 1]?.focus()
}
