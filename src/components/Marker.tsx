import type { ReactNode } from 'react'
import { Kit, OpenKit } from '../art/Kit'
import type { Kit as KitColours } from '../../shared/types'
import './marker.css'

interface Props {
  kit: KitColours
  number?: number | string | null
  /** The name plate under the shirt. */
  name: ReactNode
  captain?: boolean
  empty?: boolean
  /** Makes the marker a button. */
  onPick?: () => void
  picked?: boolean
  /** What a screen reader says for the button. */
  label?: string
}

/** A player on the pitch: their shirt, with a name plate at their feet. */
export function Marker({ kit, number, name, captain, empty, onPick, picked, label }: Props) {
  const className = `marker${empty ? ' empty' : ''}${picked ? ' picked' : ''}`
  const content = (
    <>
      <span className="marker-kit">
        {empty ? <OpenKit /> : <Kit kit={kit} number={number} />}
        {captain && (
          <span className="marker-captain" title="Captain">
            C
          </span>
        )}
      </span>
      <span className="marker-name">{name}</span>
    </>
  )
  if (!onPick) return <span className={className}>{content}</span>
  return (
    <button type="button" className={className} onClick={onPick} aria-pressed={picked} aria-label={label}>
      {content}
    </button>
  )
}
