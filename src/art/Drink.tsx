import { useId } from 'react'
import { CrestShapes } from './Crest'

const BODY = 'M-60 -56H60L44 96Q43 103 36 103H-36Q-43 103 -44 96Z'
const LID = 'M-68 -74H68V-56H-68ZM-56 -90H56V-74H-56Z'
const STRAW = 'M2 -90 20 -166 66 -184 70 -174 30 -158 14 -90Z'

/** A cold drink from the stalls, printed like the ball and the trophy. */
export function Drink({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg className={className} viewBox="-100 -190 200 300" aria-hidden="true">
      <defs>
        <pattern id={`${id}dots`} width="3.3" height="3.3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="1.65" cy="1.65" r="1.02" fill="#2c3f86" />
        </pattern>
        <clipPath id={`${id}line`}>
          <rect x="-4000" y="60" width="8000" height="62" transform="rotate(-45)" />
        </clipPath>
        <clipPath id={`${id}cup`}>
          <path d={`${BODY}${LID}${STRAW}`} />
        </clipPath>
        <clipPath id={`${id}straw`}>
          <path d={STRAW} />
        </clipPath>
      </defs>
      <rect x="-4000" y="60" width="8000" height="62" transform="rotate(-45)" fill="var(--paper)" />
      <circle cx="58" cy="34" r="104" fill="var(--deep)" />
      <g clipPath={`url(#${id}line)`}>
        <circle cx="58" cy="34" r="104" fill="var(--blue)" />
      </g>
      <g transform="rotate(-7)">
        <path d={STRAW} fill="var(--paper)" />
        <g clipPath={`url(#${id}straw)`} fill="var(--blue)">
          {[-96, -120, -144, -168, -192].map((y) => (
            <path key={y} d={`M-10 ${y}L90 ${y - 34}V${y - 23}L-10 ${y + 11}Z`} />
          ))}
        </g>
        <path d={BODY} fill="var(--paper)" />
        <path d={LID} fill="var(--ink)" />
        <path d="M-60 -70H-20V-66H-60Z" fill="var(--paper)" />
        <g transform="translate(-35 -17) scale(.37)" color="var(--ink)">
          <CrestShapes />
        </g>
        <path d="M80 -200V110H-6C24 74 30 20 26 -40 24 -80 34 -150 40 -200Z" fill={`url(#${id}dots)`} clipPath={`url(#${id}cup)`} />
        <path d="M-51 -46H-44L-32 92H-38Z" fill="#fff" />
      </g>
    </svg>
  )
}
