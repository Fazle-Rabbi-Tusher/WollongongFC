import { useId, useState } from 'react'
import { matchTitle, places as placesFor } from '../../shared/knockout'
import { GROUP_NAMES, ORDINALS, STAGE_NAMES } from '../../shared/schedule'
import type { Match, OrganiserData, Side, Stage } from '../../shared/types'

export type MatchDraft = Pick<Match, 'stage' | 'group' | 'home' | 'away' | 'time' | 'pitch'>

export const blankMatch: MatchDraft = {
  stage: 'group',
  group: null,
  home: { teamId: null, label: '' },
  away: { teamId: null, label: '' },
  time: '',
  pitch: '',
}

interface Props {
  data: OrganiserData
  start: MatchDraft
  submit: string
  onSubmit: (match: MatchDraft) => Promise<unknown>
  onCancel: () => void
}

/** Adds a match, or moves one: who plays, when and where. */
export function MatchForm({ data, start, submit, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState<MatchDraft>(start)
  const [busy, setBusy] = useState(false)
  const id = useId()
  const set = (change: Partial<MatchDraft>) => setDraft({ ...draft, ...change })

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await onSubmit(draft)
      // Ready for the next one, in case there are several to add.
      setDraft({ ...blankMatch, stage: draft.stage, group: draft.group })
    } catch {
      // Already reported at the bottom of the screen.
    }
    setBusy(false)
  }

  return (
    <form className="match-form" onSubmit={save}>
      <div className="field-row">
        <label htmlFor={`${id}stage`}>Stage</label>
        <select id={`${id}stage`} value={draft.stage} onChange={(event) => set({ stage: event.target.value as Stage })}>
          {Object.entries(STAGE_NAMES).map(([stage, name]) => (
            <option key={stage} value={stage}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {draft.stage === 'group' && (
        <div className="field-row">
          <label htmlFor={`${id}group`}>Group</label>
          <select id={`${id}group`} value={draft.group ?? ''} onChange={(event) => set({ group: event.target.value || null })}>
            <option value="">No group</option>
            {GROUP_NAMES.map((group) => (
              <option key={group}>{group}</option>
            ))}
          </select>
        </div>
      )}
      <SideSelect id={`${id}home`} label="First team" side={draft.home} data={data} onChange={(home) => set({ home })} />
      <SideSelect id={`${id}away`} label="Second team" side={draft.away} data={data} onChange={(away) => set({ away })} />
      <div className="field-row">
        <label htmlFor={`${id}time`}>Kick-off</label>
        <input id={`${id}time`} type="time" value={draft.time} onChange={(event) => set({ time: event.target.value })} />
      </div>
      <div className="field-row">
        <label htmlFor={`${id}pitch`}>Pitch</label>
        <input id={`${id}pitch`} value={draft.pitch} maxLength={20} autoComplete="off" onChange={(event) => set({ pitch: event.target.value })} />
      </div>
      <div className="form-actions">
        <button type="submit" className="btn small" disabled={busy}>
          {submit}
        </button>
        <button type="button" className="btn line small" onClick={onCancel}>
          Close
        </button>
      </div>
    </form>
  )
}

interface SideSelectProps {
  id: string
  label: string
  side: Side
  data: OrganiserData
  onChange: (side: Side) => void
}

/** A team, or a place that fills itself in, like "Winner Semi-final 1". */
function SideSelect({ id, label, side, data: { teams, matches, settings }, onChange }: SideSelectProps) {
  const playing = teams.filter((team) => team.status !== 'withdrawn' || team.id === side.teamId)
  const groups = [...new Set(teams.flatMap((team) => (team.group ? [team.group] : [])))].sort()
  const ranks = ORDINALS.slice(0, Math.max(2, placesFor(groups.length, settings.knockout).each))
  const places = [
    ...(groups.length === 1 ? ranks.map((rank) => `${rank} place`) : groups.flatMap((group) => ranks.map((rank) => `${rank} Group ${group}`))),
    ...matches
      .filter((match) => match.stage === 'quarter' || match.stage === 'semi')
      .flatMap((match) => [`Winner ${matchTitle(match, matches)}`, `Loser ${matchTitle(match, matches)}`]),
  ]
  if (side.label && !places.includes(side.label)) places.push(side.label)
  const value = side.teamId ?? (side.label ? `place:${side.label}` : '')
  return (
    <div className="field-row">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value
          // The place stays behind a team picked by hand, so the other places still add up.
          onChange(next.startsWith('place:') ? { teamId: null, label: next.slice(6) } : next ? { teamId: next, label: side.label } : { teamId: null, label: '' })
        }}
      >
        <option value="">To be decided</option>
        <optgroup label="Teams">
          {playing.map((team) => (
            <option key={team.id} value={team.id}>
              {team.sheet.teamName}
              {team.status === 'pending' && ' (not paid)'}
            </option>
          ))}
        </optgroup>
        {places.length > 0 && (
          <optgroup label="Filled in by results">
            {places.map((place) => (
              <option key={place} value={`place:${place}`}>
                {place}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  )
}
