import { FORMATION_IDS } from '../../shared/formations'
import type { FormationId } from '../../shared/types'
import './formation-picker.css'

interface Props {
  value: FormationId
  onChange: (next: FormationId) => void
}

export function FormationPicker({ value, onChange }: Props) {
  return (
    <fieldset className="formations">
      <legend className="visually-hidden">Formation</legend>
      {FORMATION_IDS.map((id) => (
        <label key={id}>
          <input type="radio" name="formation" value={id} checked={id === value} onChange={() => onChange(id)} />
          <span>{id}</span>
        </label>
      ))}
    </fieldset>
  )
}
