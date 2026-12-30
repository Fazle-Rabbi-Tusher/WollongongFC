import { KIT_PATTERNS } from '../../shared/validation'
import type { Kit as KitColours } from '../../shared/types'
import { Kit } from '../art/Kit'
import { COLOURS, PATTERN_NAMES } from '../art/kits'
import './kit-picker.css'

interface Props {
  kit: KitColours
  onChange: (kit: KitColours) => void
}

/** Shirt colours and pattern, with the finished shirt beside them. */
export function KitPicker({ kit, onChange }: Props) {
  return (
    <div className="kit-picker">
      <Kit kit={kit} className="kit-picker-shirt" />
      <div className="kit-picker-options">
        <Swatches name="kit-base" legend="Shirt colour" value={kit.base} onChange={(base) => onChange({ ...kit, base })} />
        <Swatches name="kit-trim" legend="Second colour" value={kit.trim} onChange={(trim) => onChange({ ...kit, trim })} />
        <fieldset>
          <legend>Pattern</legend>
          <div className="patterns">
            {KIT_PATTERNS.map((pattern) => (
              <label key={pattern}>
                <input
                  type="radio"
                  name="kit-pattern"
                  value={pattern}
                  checked={kit.pattern === pattern}
                  onChange={() => onChange({ ...kit, pattern })}
                />
                <span>
                  <Kit kit={{ ...kit, pattern }} small />
                  {PATTERN_NAMES[pattern]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  )
}

interface SwatchesProps {
  name: string
  legend: string
  value: string
  onChange: (value: string) => void
}

function Swatches({ name, legend, value, onChange }: SwatchesProps) {
  return (
    <fieldset>
      <legend>
        {legend} <span>{COLOURS.find((colour) => colour.value === value)?.name}</span>
      </legend>
      <div className="swatches">
        {COLOURS.map((colour) => (
          <label key={colour.value} title={colour.name}>
            <input
              type="radio"
              name={name}
              value={colour.value}
              checked={colour.value === value}
              onChange={() => onChange(colour.value)}
              aria-label={colour.name}
            />
            <span style={{ background: colour.value }} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
