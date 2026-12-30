import type { ReactNode } from 'react'
import { FORMATIONS } from '../../shared/formations'
import type { FormationId } from '../../shared/types'
import './field.css'

interface Props {
  formation: FormationId
  /** Draws one player. Called once per spot, goalkeeper first. */
  player: (index: number) => ReactNode
  /** Tilted away from you, or flat from above. */
  tilt?: boolean
  label?: string
}

/** A 7-a-side pitch with a player standing on each spot of the formation. */
export function Field({ formation, player, tilt = false, label }: Props) {
  return (
    <div className={tilt ? 'field tilt' : 'field'} role="group" aria-label={label ?? `${formation} formation`}>
      <div className="field-plane">
        <svg className="field-lines" viewBox="0 0 680 860" preserveAspectRatio="none" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="6">
            <rect x="20" y="20" width="640" height="820" />
            <path d="M20 430H660" />
            <circle cx="340" cy="430" r="88" />
            <rect x="170" y="690" width="340" height="150" />
            <rect x="250" y="780" width="180" height="60" />
            <path d="M264 690A88 88 0 0 1 416 690" />
            <rect x="170" y="20" width="340" height="150" />
            <rect x="250" y="20" width="180" height="60" />
            <path d="M264 170A88 88 0 0 0 416 170" />
            <path d="M20 44A24 24 0 0 0 44 20M636 20A24 24 0 0 0 660 44M660 816A24 24 0 0 0 636 840M44 840A24 24 0 0 0 20 816" />
          </g>
          <g fill="currentColor">
            <circle cx="340" cy="430" r="6" />
            <circle cx="340" cy="736" r="6" />
            <circle cx="340" cy="124" r="6" />
          </g>
        </svg>
        {FORMATIONS[formation].spots.map((spot, i) => (
          <div key={i} className="field-spot" style={{ left: `${3 + spot.x * 0.94}%`, top: `${98 - spot.y * 0.94}%` }}>
            {player(i)}
          </div>
        ))}
      </div>
    </div>
  )
}
