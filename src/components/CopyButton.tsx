import { useEffect, useRef, useState } from 'react'
import { copyText, shareLink } from '../lib/browser'
import './copy-button.css'

interface CopyButtonProps {
  /** What ends up on the clipboard. */
  text: string
  label: string
  /** A link gets a chain for its icon. Anything else gets two sheets. */
  link?: boolean
  /** Opens the phone's share menu for this link. Copies it where there is no such menu. */
  share?: boolean
  /** The full name for screen readers, where the label only says "Copy". */
  name?: string
  className?: string
}

/** Copies text to paste somewhere else, or shares a link. Says so on the button for a moment once something is copied. */
export function CopyButton({ text, label, link = false, share = false, name, className = 'btn line small' }: CopyButtonProps) {
  const [state, setState] = useState<'' | 'copied' | 'refused'>('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copied = state === 'copied'
  const done = share ? 'Link copied' : 'Copied'
  const copy = async () => {
    if (share && (await shareLink(text))) return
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
            {share ? <Share /> : link ? <Chain /> : <Sheets />}
          </svg>
          <span>{label}</span>
        </span>
        <span className="copy-face">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <Tick />
          </svg>
          <span>{done}</span>
        </span>
      </button>
      {state === 'refused' && (
        <span className="copy-by-hand">
          Your browser blocked copying. Press and hold this instead: <strong>{text}</strong>
        </span>
      )}
      <span role="status" className="visually-hidden">
        {copied && done}
      </span>
    </>
  )
}

const Share = () => (
  <>
    <path d="m8.3 10.4 7.4-3.8M8.3 13.6l7.4 3.8" />
    <circle cx="5.8" cy="12" r="2.8" />
    <circle cx="18.2" cy="5.6" r="2.8" />
    <circle cx="18.2" cy="18.4" r="2.8" />
  </>
)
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
