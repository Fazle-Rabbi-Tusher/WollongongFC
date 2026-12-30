import { useState, type ReactNode } from 'react'

interface Props {
  onAct: () => Promise<unknown>
  children: ReactNode
  className?: string
  disabled?: boolean
  /** Asks first, in the page itself. */
  confirm?: { question: string; yes: string; no?: string }
}

/** A button that waits for its work to finish, and can ask "are you sure" first. */
export function ActionButton({ onAct, children, className = 'btn small', disabled, confirm }: Props) {
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  const run = async () => {
    setAsking(false)
    setBusy(true)
    try {
      await onAct()
    } catch {
      // Already reported at the bottom of the screen.
    } finally {
      setBusy(false)
    }
  }

  if (asking && confirm) {
    return (
      <span className="asking" role="group" aria-label={confirm.question}>
        <span>{confirm.question}</span>
        <button type="button" className="btn small" onClick={() => void run()}>
          {confirm.yes}
        </button>
        <button type="button" className="btn line small" autoFocus onClick={() => setAsking(false)}>
          {confirm.no ?? 'Cancel'}
        </button>
      </span>
    )
  }
  return (
    <button type="button" className={className} disabled={disabled || busy} aria-busy={busy} onClick={() => (confirm ? setAsking(true) : void run())}>
      {children}
    </button>
  )
}
