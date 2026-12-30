import { useEffect, useRef, useState } from 'react'
import { copyText } from '../lib/browser'
import './copy-button.css'

interface CopyButtonProps {
  /** What ends up on the clipboard. */
  text: string
  label: string
  /** A link gets a chain for its icon. Anything else gets two sheets. */
  link?: boolean
  /** The full name for screen readers, where the label only says "Copy". */
  name?: string
  className?: string
}

/** Copies text to paste somewhere else, and says so on the button for a moment. */
export function CopyButton({ text, label, link = false, name, className = 'btn line small' }: CopyButtonProps) {
  const [state, setState] = useState<'' | 'copied' | 'refused'>('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copied = state === 'copied'
  const copy = async () => {
    const worked = await copyText(text)
    setState(worked ? 'copied' : 'refused')
    clearTimeout(timer.current)
    if (worked) timer.current = setTimeout(() => setState(''), 2500)
  }
  return (
    <>
      <button type="button" className={`${className} copy`} data-copied={copied} aria-label={name} onClick={() => void copy()}>
        <span className="copy-face">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {link ? <Chain /> : <Sheets />}
          </svg>
          <span>{label}</span>
        </span>
        <span className="copy-face">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <Tick />
          </svg>
          <span>Copied</span>
        </span>
      </button>
      {state === 'refused' && (
        <span className="copy-by-hand">
          Your browser blocked copying. Press and hold this instead: <strong>{text}</strong>
        </span>
      )}
      <span role="status" className="visually-hidden">
        {copied && 'Copied'}
      </span>
    </>
  )
}

const Chain = () => (
  <g transform="rotate(-45 12 12)">
    <path d="M10 7.2H6.8a4.8 4.8 0 0 0 0 9.6H10" />
    <path d="M14 7.2h3.2a4.8 4.8 0 0 1 0 9.6H14" />
    <path d="M8 12h8" />
  </g>
)
const Sheets = () => (
  <>
    <path d="M8.5 8.5h12v12h-12z" />
    <path d="M15.5 5.5v-2h-12v12h2" />
  </>
)
const Tick = () => <path d="m3.5 12.5 5.8 5.8L20.5 7" />
