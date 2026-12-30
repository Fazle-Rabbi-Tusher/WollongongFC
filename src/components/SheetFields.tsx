import { useRef, useState } from 'react'
import { FORMATIONS, LINE_NAMES } from '../../shared/formations'
import type { Line } from '../../shared/types'
import { nameKey, type Errors } from '../../shared/validation'
import { Field } from '../art/Field'
import { keeperKit } from '../art/kits'
import { changeFormation, changeRow, rowAt, samePlace, swapPlaces, type Place, type SheetDraft } from '../lib/draft'
import { FormationPicker } from './FormationPicker'
import { Marker } from './Marker'
import { FieldError } from './TextInput'
import './sheet.css'

interface Props {
  draft: SheetDraft
  onChange: (next: SheetDraft) => void
  errors: Errors
  captain: string
}

/**
 * The team sheet: formation, players and bench, with a pitch that follows along.
 * Renders three blocks for the `.sheet-form` grid, which puts the pitch beside
 * the rows on wide screens and above them on phones.
 */
export function SheetFields({ draft, onChange, errors, captain }: Props) {
  const [picked, setPicked] = useState<Place | null>(null)
  const rows = useRef<HTMLElement>(null)
  const { spots, summary } = FORMATIONS[draft.formation]
  const isCaptain = (name: string) => nameKey(name) !== '' && nameKey(name) === nameKey(captain)

  /** An empty shirt opens its name field. Two shirts in a row trade places. */
  const pick = (place: Place) => {
    if (samePlace(picked, place)) return setPicked(null)
    if (picked) {
      onChange(swapPlaces(draft, picked, place))
      return setPicked(null)
    }
    if (rowAt(draft, place).name.trim()) return setPicked(place)
    rows.current?.querySelector<HTMLInputElement>(`[id="${place.list}.${place.index}.name"]`)?.focus()
  }

  const marker = (place: Place, position: string, line: Line) => {
    const { name, number } = rowAt(draft, place)
    const shown = name.trim()
    return (
      <Marker
        kit={line === 'GK' ? keeperKit(draft.kit) : draft.kit}
        number={number.trim()}
        name={shown || position}
        captain={isCaptain(shown)}
        empty={!shown}
        picked={samePlace(picked, place)}
        onPick={() => pick(place)}
        label={shown ? `${shown}, ${position}. Choose to swap places.` : `${position}, no name yet`}
      />
    )
  }

  const named = [...draft.starters, ...draft.subs].filter((row) => row.name.trim()).length
  const holding = picked && rowAt(draft, picked).name.trim()

  return (
    <>
      <section className="sheet-shape" aria-labelledby="shape-title">
        <h2 id="shape-title" className="subtitle">
          Team sheet
        </h2>
        <FormationPicker value={draft.formation} onChange={(formation) => onChange(changeFormation(draft, formation))} />
        <p>{summary}</p>
      </section>

      <div className="sheet-pitch">
        <div className="sheet-pitch-in">
          <Field formation={draft.formation} player={(index) => marker({ list: 'starters', index }, spots[index]!.name, spots[index]!.line)} />
          {draft.subs.length > 0 && (
            <div className="bench" role="group" aria-label="Substitutes">
              {draft.subs.map((sub, index) => (
                <div key={index}>{marker({ list: 'subs', index }, 'Sub', sub.line)}</div>
              ))}
            </div>
          )}
          <p className="sheet-hint" aria-live="polite">
            {holding
              ? `Now choose where ${holding} should go.`
              : named > 1
                ? 'Choose one shirt, then another, to swap them.'
                : 'Choose a shirt to add a name.'}
          </p>
        </div>
      </div>

      <section className="sheet-rows" ref={rows} aria-label="Players">
        <div className="sheet-head" aria-hidden="true">
          <span>Position</span>
          <span>Player name</span>
          <span>No.</span>
        </div>
        {spots.map((spot, index) => (
          <PlayerRow
            key={index}
            place={{ list: 'starters', index }}
            position={spot.name}
            draft={draft}
            onChange={onChange}
            errors={errors}
          />
        ))}
        {draft.subs.length > 0 && <h3>Subs, if you have them</h3>}
        {draft.subs.map((_, index) => (
          <PlayerRow key={`sub${index}`} place={{ list: 'subs', index }} draft={draft} onChange={onChange} errors={errors} />
        ))}
        <p className="field-hint">Shirt numbers are optional.</p>
      </section>
    </>
  )
}

interface PlayerRowProps {
  place: Place
  /** Fixed for starters. Subs choose which line they cover. */
  position?: string
  draft: SheetDraft
  onChange: (next: SheetDraft) => void
  errors: Errors
}

function PlayerRow({ place, position, draft, onChange, errors }: PlayerRowProps) {
  const path = `${place.list}.${place.index}`
  const row = rowAt(draft, place)
  const who = position ?? `Sub ${place.index + 1}`
  const problems = [`${path}.name`, `${path}.number`].filter((key) => errors[key])
  const field = (key: 'name' | 'number') => ({
    id: `${path}.${key}`,
    name: `${path}.${key}`,
    value: row[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onChange(changeRow(draft, place, { [key]: event.target.value })),
    'aria-invalid': errors[`${path}.${key}`] ? true : undefined,
    'aria-describedby': errors[`${path}.${key}`] ? `${path}.${key}-error` : undefined,
  })
  return (
    <div className="sheet-row">
      {position ? (
        <label htmlFor={`${path}.name`}>{position}</label>
      ) : (
        <select
          aria-label={`${who}, position`}
          value={draft.subs[place.index]!.line}
          onChange={(event) => onChange(changeRow(draft, place, { line: event.target.value as Line }))}
        >
          {Object.entries(LINE_NAMES).map(([line, name]) => (
            <option key={line} value={line}>
              {name}
            </option>
          ))}
        </select>
      )}
      <input {...field('name')} aria-label={`${who}, player name`} autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={60} enterKeyHint="next" />
      <input {...field('number')} aria-label={`${who}, shirt number, optional`} autoComplete="off" inputMode="numeric" maxLength={2} enterKeyHint="next" className="num" />
      {problems.map((key) => (
        <FieldError key={key} name={key} error={errors[key]} />
      ))}
    </div>
  )
}
