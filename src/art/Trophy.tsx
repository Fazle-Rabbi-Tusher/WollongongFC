import { useId } from 'react'

/** The cup from the crest, printed in the same halftone as the ball. */
export function Trophy({ className }: { className?: string }) {
  const id = useId()
  const cup =
    'M54 18H146C149 74 139 108 113 122V136L126 166H74L87 136V122C61 108 51 74 54 18ZM62 170H138V186H62Z'
  return (
    <svg viewBox="0 0 200 236" className={className} aria-hidden="true">
      <defs>
        <pattern id={`${id}d`} width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="2.3" cy="2.3" r="1.42" fill="#2c3f86" />
        </pattern>
        <clipPath id={`${id}c`}>
          <path d={cup} />
        </clipPath>
      </defs>
      <g fill="none" stroke="var(--paper)" strokeWidth="9" strokeLinecap="round">
        <path d="M55 34C36 26 17 26 15 38 13 72 34 100 70 112" />
        <path d="M145 34C164 26 183 26 185 38 187 72 166 100 130 112" />
      </g>
      <path d="M145 34C164 26 183 26 185 38 187 72 166 100 130 112" fill="none" stroke={`url(#${id}d)`} strokeWidth="9" strokeLinecap="round" />
      <path d={cup} fill="var(--paper)" />
      <path d="M116 0H200V200H104C120 176 113 150 112 128 126 104 128 60 116 0Z" fill={`url(#${id}d)`} clipPath={`url(#${id}c)`} />
      <path d="M64 28H72C72 62 76 86 90 104 74 92 64 66 64 28Z" fill="#fff" />
      <path d="M50 190H150V224H50Z" fill="var(--ink)" />
      <path d="M78 199H122V214H78Z" fill="var(--paper)" />
      <path d="M46 8H154V18H46Z" fill="var(--paper)" />
      <path d="M120 8H154V18H120Z" fill={`url(#${id}d)`} />
    </svg>
  )
}
