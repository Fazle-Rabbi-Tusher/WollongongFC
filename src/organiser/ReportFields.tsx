import { useId, useState } from 'react'
import { Link } from 'react-router'
import { squadOf } from '../../shared/formations'
import type { Goal, Player, PlayerRef, Registration, Report, StatId } from '../../shared/types'
import '../components/leader-list.css'

type SideName = 'home' | 'away'
const BLANK: Goal = { by: null, assist: null }

const refTo = (team: Registration, { id, name }: Player): PlayerRef => ({ id, name, teamId: team.id })

/** The squad the way people call it from the sideline: by shirt number, then by name. */
const lineUp = (team: Registration) =>
  squadOf(team.sheet).sort((a, b) => (a.number ?? 100) - (b.number ?? 100) || a.name.localeCompare(b.name, 'en'))

/** Options for a squad, plus anyone chosen earlier who has since left the team sheet. */
function PlayerOptions({ team, chosen }: { team: Registration; chosen?: PlayerRef | null }) {
  const squad = lineUp(team)
  return (
    <>
      {squad.map(({ id, name, number }) => (
        <option key={id} value={id}>
          {number !== null && `${number} `}
          {name}
        </option>
      ))}
      {chosen && chosen.teamId === team.id && !squad.some(({ id }) => id === chosen.id) && (
        <option value={chosen.id}>{chosen.name} (left the team)</option>
      )}
    </>
  )
}

/** Finds the chosen player among the teams, or keeps the one who was there before. */
function pick(id: string, teams: (Registration | undefined)[], before?: PlayerRef | null): PlayerRef | null {
  for (const team of teams) {
    const player = team && squadOf(team.sheet).find((other) => other.id === id)
    if (player) return refTo(team, player)
  }
  return before?.id === id ? before : null
}

interface GoalRowsProps {
  team: Registration
  goals: Goal[]
  score: number
  assists: boolean
  onChange: (goals: Goal[]) => void
}

/** One line per goal, each asking who scored it. */
export function GoalRows({ team, goals, score, assists, onChange }: GoalRowsProps) {
  const name = team.sheet.teamName
  if (!score) return null
  if (!squadOf(team.sheet).length) {
    return (
      <p className="goal-rows field-hint">
        {name} has no players yet. Add them on the <Link to="/organiser">Teams</Link> tab to choose who scored.
      </p>
    )
  }
  const rows = Array.from({ length: score }, (_, i) => goals[i] ?? BLANK)
  const change = (index: number, goal: Goal) => onChange(rows.map((row, i) => (i === index ? goal : row)))
  return (
    <ol className="goal-rows">
      {rows.map(({ by, assist }, i) => {
        const scorer = by === 'own' ? null : by
        const which = `${name}, goal ${i + 1}`
        const setUp = assists && scorer !== null
        return (
          <li key={i} className={setUp ? 'set-up' : by ? undefined : 'unnamed'}>
            <select
              aria-label={`${which}: who scored`}
              value={by === 'own' ? 'own' : (by?.id ?? '')}
              onChange={({ target: { value } }) => {
                const next = value === 'own' ? 'own' : pick(value, [team], scorer)
                const keep = next && next !== 'own' && assist?.id !== next.id
                change(i, { by: next, assist: keep ? assist : null })
              }}
            >
              <option value="">Who scored?</option>
              <PlayerOptions team={team} chosen={scorer} />
              <option value="own">Own goal</option>
            </select>
            {setUp && (
              <select
                aria-label={`${which}: who set it up`}
                value={assist?.id ?? ''}
                onChange={({ target: { value } }) => change(i, { by, assist: value === scorer.id ? null : pick(value, [team], assist) })}
              >
                <option value="">No assist</option>
                <PlayerOptions team={team} chosen={assist} />
              </select>
            )}
          </li>
        )
      })}
    </ol>
  )
}

interface ExtrasProps {
  report: Report
  home: Registration
  away: Registration
  stats: StatId[]
  onChange: (report: Partial<Report>) => void
}

/** Player of the match, and cards. */
export function Extras({ report, home, away, stats, onChange }: ExtrasProps) {
  const id = useId()
  const [booked, setBooked] = useState('')
  const teams = { home, away }

  const groups = (chosen?: PlayerRef | null) =>
    [home, away].map((team) => (
      <optgroup key={team.id} label={team.sheet.teamName}>
        <PlayerOptions team={team} chosen={chosen} />
      </optgroup>
    ))
  const show = (colour: 'yellow' | 'red') => {
    const who = pick(booked, [home, away])
    if (!who) return
    const side: SideName = who.teamId === home.id ? 'home' : 'away'
    onChange({ [side]: { ...report[side], [colour]: [...report[side][colour], who] } })
    setBooked('')
  }
  const cards = (['home', 'away'] as const).flatMap((side) =>
    (['yellow', 'red'] as const).flatMap((colour) => report[side][colour].map((who, index) => ({ side, colour, who, index }))),
  )
  const nameOf = (who: PlayerRef) => pick(who.id, [home, away], who)!.name

  return (
    <>
      {stats.includes('best') && (
        <div className="field-row">
          <label htmlFor={`${id}best`}>Player of the match</label>
          <select
            id={`${id}best`}
            value={report.best?.id ?? ''}
            onChange={({ target: { value } }) => onChange({ best: pick(value, [home, away], report.best) })}
          >
            <option value="">Not chosen</option>
            {groups(report.best)}
          </select>
        </div>
      )}
      {stats.includes('cards') && (
        <div className="field-row">
          <label htmlFor={`${id}card`}>Cards</label>
          {cards.length > 0 && (
            <ul className="booked">
              {cards.map(({ side, colour, who, index }) => (
                <li key={`${side}${colour}${index}`}>
                  <span className={`card-mark ${colour}`}>
                    <span className="visually-hidden">{colour}</span>
                  </span>
                  <span>
                    {nameOf(who)} <small>{teams[side].sheet.teamName}</small>
                  </span>
                  <button
                    type="button"
                    className="link"
                    aria-label={`Take back the ${colour} card for ${nameOf(who)}`}
                    onClick={() =>
                      onChange({ [side]: { ...report[side], [colour]: report[side][colour].filter((_, i) => i !== index) } })
                    }
                  >
                    Take back
                  </button>
                </li>
              ))}
            </ul>
          )}
          <select id={`${id}card`} value={booked} onChange={(event) => setBooked(event.target.value)}>
            <option value="">Choose a player</option>
            {groups()}
          </select>
          <div className="card-buttons">
            {(['yellow', 'red'] as const).map((colour) => (
              <button key={colour} type="button" className="btn line small" disabled={!booked} onClick={() => show(colour)}>
                <span className={`card-mark ${colour}`} aria-hidden="true" />
                {colour === 'yellow' ? 'Yellow' : 'Red'} card
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
