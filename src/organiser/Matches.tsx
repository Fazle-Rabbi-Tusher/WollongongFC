import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatTime, plural } from '../../shared/format'
import { matchTitle, resolver } from '../../shared/knockout'
import { byKickoff } from '../../shared/standings'
import { emptyReport, namesOn, scorerText } from '../../shared/stats'
import type { Goal, Match, Registration, Report, StatId } from '../../shared/types'
import { Kit, OpenKit } from '../art/Kit'
import { ActionButton } from './ActionButton'
import { useOrganiser } from './context'
import { blankMatch, MatchForm } from './MatchForm'
import { Extras, GoalRows } from './ReportFields'

/** Made for one thumb on the sideline. Scores save by themselves a moment after each tap. */
export function Matches() {
  const { data, send } = useOrganiser()
  const [adding, setAdding] = useState(false)
  const { matches } = data
  const sideTeam = useMemo(() => {
    const paid = data.teams.filter((team) => team.status === 'confirmed')
    const resolve = resolver(
      paid.map((team) => ({ id: team.id, name: team.sheet.teamName, group: team.group })),
      matches,
    )
    const byId = new Map(data.teams.map((team) => [team.id, team]))
    return (match: Match, side: 'home' | 'away') => byId.get(resolve(match[side]) ?? '')
  }, [data.teams, matches])

  const ordered = [...matches].sort(byKickoff)
  const sections = [
    { title: 'In play', list: ordered.filter((match) => !match.final && match.homeScore !== null) },
    { title: 'To play', list: ordered.filter((match) => !match.final && match.homeScore === null) },
    { title: 'Finished', list: ordered.filter((match) => match.final).reverse() },
  ]
  return (
    <>
      <div className="desk-head">
        <h1 className="title">Matches</h1>
        {!adding && (
          <button type="button" className="btn line small" onClick={() => setAdding(true)}>
            Add a match
          </button>
        )}
      </div>
      {adding && (
        <section aria-labelledby="add-title">
          <h2 id="add-title" className="subtitle">
            Add a match
          </h2>
          <MatchForm
            data={data}
            start={blankMatch}
            submit="Add match"
            onSubmit={(match) => send('POST', 'matches', { matches: [match] }, 'Match added.')}
            onCancel={() => setAdding(false)}
          />
        </section>
      )}
      {!matches.length && (
        <p className="message">
          Create the whole fixture list on the <Link to="/organiser/draw">Draw</Link> tab, or add matches one by one here.
        </p>
      )}
      <RunningLate />
      {sections.map(
        ({ title, list }) =>
          list.length > 0 && (
            <section key={title} aria-label={title}>
              <h2 className="subtitle">{title}</h2>
              <ul className="score-cards">
                {list.map((match) => (
                  <ScoreCard key={match.id} match={match} home={sideTeam(match, 'home')} away={sideTeam(match, 'away')} />
                ))}
              </ul>
            </section>
          ),
      )}
    </>
  )
}

/** Moves everything still to play, which beats editing each match on a busy day. */
function RunningLate() {
  const { data, send } = useOrganiser()
  const [shift, setShift] = useState('10')
  const id = useId()
  const waiting = data.matches.filter((match) => match.time && match.homeScore === null).length
  if (!waiting) return null
  return (
    <details className="late">
      <summary>Running late, or early?</summary>
      <div>
        <label htmlFor={id}>Move the {plural(waiting, 'match', 'matches')} still to play</label>
        <select id={id} value={shift} onChange={(event) => setShift(event.target.value)}>
          {[5, 10, 15, 20, 30, 45, 60, -5, -10, -15, -30].map((minutes) => (
            <option key={minutes} value={minutes}>
              {Math.abs(minutes)} minutes {minutes > 0 ? 'later' : 'earlier'}
            </option>
          ))}
        </select>
        <ActionButton onAct={() => send('PUT', 'matches', { minutes: Number(shift) }, 'New times are on the site.')}>Move them</ActionButton>
      </div>
    </details>
  )
}

type ScoreKey = 'homeScore' | 'awayScore' | 'homePens' | 'awayPens'
type Scores = Record<ScoreKey, number | null>
type Tally = Scores & { report: Report }
/** Only what somebody touched here, so it never undoes what others enter for the same match. */
type Change = Partial<Scores> & { report?: Partial<Report> }
const join = (first: Change, second: Change): Change => ({
  ...first,
  ...second,
  ...((first.report || second.report) && { report: { ...first.report, ...second.report } }),
})
const tallyOf = ({ homeScore, awayScore, homePens, awayPens, report }: Match): Tally => ({
  homeScore,
  awayScore,
  homePens,
  awayPens,
  report: report ?? emptyReport(),
})

/** Takes one goal back: the last that nobody has put a name to, or else the last one. */
function dropGoal(goals: Goal[], score: number): Goal[] {
  if (goals.length <= score) return goals
  const unnamed = goals.findLastIndex(({ by }) => !by)
  return goals.filter((_, i) => i !== (unnamed < 0 ? goals.length - 1 : unnamed))
}

/** "Cards and player of the match" */
function extrasTitle(stats: StatId[], scorers: boolean) {
  const parts = [
    scorers && 'scorers',
    stats.includes('cards') && 'cards',
    stats.includes('best') && 'player of the match',
  ].filter((part) => part !== false)
  const text = [parts.slice(0, -1).join(', '), parts.at(-1)].filter(Boolean).join(' and ')
  return text && text[0]!.toUpperCase() + text.slice(1)
}

interface ScoreCardProps {
  match: Match
  home: Registration | undefined
  away: Registration | undefined
}

function ScoreCard({ match, home, away }: ScoreCardProps) {
  const { data, send } = useOrganiser()
  const [tally, setTally] = useState(() => tallyOf(match))
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'failed'>('')
  const [editing, setEditing] = useState(false)
  const waiting = useRef<Change | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Someone else may be scoring the same match. Their change shows unless one is half made here.
  useEffect(() => {
    if (!waiting.current) setTally(tallyOf(match))
  }, [match])

  const save = useCallback(
    async (scores: Partial<Scores>, final?: boolean) => {
      clearTimeout(timer.current)
      const change = join(waiting.current ?? {}, scores)
      waiting.current = null
      setState('saving')
      try {
        await send('PATCH', `matches/${match.id}`, { ...change, final })
        setState('saved')
      } catch {
        // Goes along with the next try, under anything tapped since.
        waiting.current = join(change, waiting.current ?? {})
        setState('failed')
      }
    },
    [match.id, send],
  )

  // Leaving the page must not lose the last tap.
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  }, [save])
  useEffect(
    () => () => {
      if (waiting.current) void latest.current({})
    },
    [],
  )

  /** Shows a change straight away, and saves it once the taps stop. */
  const change = (next: Change) => {
    setTally({ ...tally, ...next, report: { ...tally.report, ...next.report } })
    setState('')
    waiting.current = join(waiting.current ?? {}, next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void save({}), 700)
  }
  const step = (key: ScoreKey, by: number) => {
    const { report, ...scores } = tally
    const next = { ...scores, [key]: Math.min(99, Math.max(0, (tally[key] ?? 0) + by)) }
    // Once the scores differ again, there was no shoot-out.
    if (next.homeScore !== next.awayScore) next.homePens = next.awayPens = null
    else if (key === 'homePens' || key === 'awayPens') [next.homePens, next.awayPens] = [next.homePens ?? 0, next.awayPens ?? 0]
    const side = key === 'homeScore' ? 'home' : key === 'awayScore' ? 'away' : null
    const goals = side && dropGoal(report[side].goals, next[key]!)
    change(side && goals !== report[side].goals ? { ...next, report: { [side]: { ...report[side], goals } } } : next)
  }

  const knockout = match.stage !== 'group'
  const started = tally.homeScore !== null
  const level = started && tally.homeScore === tally.awayScore
  const undecided = knockout && level && tally.homePens === tally.awayPens
  const { stats } = data.settings
  const asksGoals = stats.includes('goals') || stats.includes('assists')
  const { report, ...scores } = tally
  const teamOf = { home, away }
  const goalRows = (side: 'home' | 'away') => {
    const team = teamOf[side]
    return (
      team &&
      asksGoals && (
        <GoalRows
          team={team}
          goals={report[side].goals}
          score={tally[`${side}Score`] ?? 0}
          assists={stats.includes('assists')}
          onChange={(goals) => change({ report: { [side]: { ...report[side], goals } } })}
        />
      )
    )
  }
  const sheetNames = namesOn([home, away].flatMap((team) => team?.sheet ?? []))
  const unnamed = asksGoals
    ? (['home', 'away'] as const).reduce((sum, side) => sum + (tally[`${side}Score`] ?? 0) - report[side].goals.filter(({ by }) => by).length, 0)
    : 0
  const extras = extrasTitle(stats, match.final && asksGoals && (tally.homeScore ?? 0) + (tally.awayScore ?? 0) > 0)
  const names = { home: home?.sheet.teamName ?? (match.home.label || 'To be decided'), away: away?.sheet.teamName ?? (match.away.label || 'To be decided') }

  if (editing) {
    return (
      <li className="score-card">
        <MatchForm
          data={data}
          start={match}
          submit="Save match"
          onSubmit={async ({ stage, group, home, away, time, pitch }) => {
            await send('PATCH', `matches/${match.id}`, { stage, group, home, away, time, pitch }, 'Match saved.')
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
        <div className="form-actions">
          {match.homeScore !== null && (
            <ActionButton
              className="btn line small"
              confirm={{ question: 'Clear the score, as if it has not started?', yes: 'Clear' }}
              onAct={() => save({ homeScore: null, awayScore: null, homePens: null, awayPens: null }, false)}
            >
              Clear score
            </ActionButton>
          )}
          <ActionButton
            className="btn line small bad"
            confirm={{ question: 'Delete this match?', yes: 'Delete' }}
            onAct={() => send('DELETE', `matches/${match.id}`, undefined, 'Match deleted.')}
          >
            Delete match
          </ActionButton>
        </div>
      </li>
    )
  }

  return (
    <li className="score-card">
      <p className="score-when">
        <strong>{formatTime(match.time) || 'No time yet'}</strong> {match.pitch}
        <span>{matchTitle(match, data.matches)}</span>
      </p>
      {(['home', 'away'] as const).map((side) => {
        const team = teamOf[side]
        const scorers = match.final && scorerText(report[side].goals, sheetNames)
        return (
          <div className="score-side" key={side}>
            {team ? <Kit kit={team.sheet.kit} small /> : <OpenKit />}
            <span className="score-name">{names[side]}</span>
            {match.final ? (
              <strong className="score-final num">
                {match[`${side}Score`]}
                {match[`${side}Pens`] !== null && <small> ({match[`${side}Pens`]})</small>}
              </strong>
            ) : (
              started && (
                <div className="score-steps">
                  <Stepper value={tally[`${side}Score`] ?? 0} name={names[side]} onStep={(by) => step(`${side}Score`, by)} />
                  {knockout && level && (
                    <Stepper small value={tally[`${side}Pens`] ?? 0} name={`${names[side]}, penalties`} onStep={(by) => step(`${side}Pens`, by)} />
                  )}
                </div>
              )
            )}
            {scorers && <p className="score-scorers">{scorers}</p>}
            {!match.final && started && goalRows(side)}
          </div>
        )
      })}
      {knockout && level && !match.final && <p className="field-hint">Level at full time? The smaller counters are for penalties.</p>}
      <Stuck match={match} home={home} away={away} />
      {started && home && away && extras && (
        <details className="score-more">
          <summary>
            {extras}
            {match.final && unnamed > 0 && <small>{plural(unnamed, 'goal has', 'goals have')} no scorer yet</small>}
          </summary>
          <div>
            {match.final &&
              asksGoals &&
              (['home', 'away'] as const).map(
                (side) =>
                  (tally[`${side}Score`] ?? 0) > 0 && (
                    <div className="field-row" key={side}>
                      <strong>{names[side]}</strong>
                      {goalRows(side)}
                    </div>
                  ),
              )}
            <Extras report={report} home={home} away={away} stats={stats} onChange={(next) => change({ report: next })} />
          </div>
        </details>
      )}
      <div className="score-act">
        {match.final ? (
          <ActionButton className="btn line small" onAct={() => save({}, false)}>
            Change the score
          </ActionButton>
        ) : started ? (
          <ActionButton onAct={() => save(scores, true)} disabled={undecided}>
            Full time
          </ActionButton>
        ) : (
          <ActionButton onAct={() => save({ homeScore: 0, awayScore: 0 })} disabled={!home || !away}>
            Kick off
          </ActionButton>
        )}
        <span className="score-state" aria-live="polite">
          {state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : ''}
          {state === 'failed' && (
            <button type="button" className="link" onClick={() => void save({})}>
              Not saved. Try again
            </button>
          )}
        </span>
        <button type="button" className="btn line small" onClick={() => setEditing(true)}>
          Edit
        </button>
      </div>
    </li>
  )
}

/** Says so when the tables cannot separate the teams and a person has to choose. */
function Stuck({ match, home, away }: ScoreCardProps) {
  const { data } = useOrganiser()
  const stuck = ([[match.home, home], [match.away, away]] as const).some(([side, team]) => {
    const place = /(?: place| Group ([\w/]+))$/.exec(side.label)
    if (team || !place) return false
    const groups = place[1]?.split('/')
    const played = data.matches.filter((other) => other.stage === 'group' && (!groups || groups.includes(other.group ?? '')))
    return played.length > 0 && played.every((other) => other.final)
  })
  if (!stuck) return null
  return <p className="form-problem">Teams finished level on everything. Use Edit to choose who takes this place.</p>
}

function Stepper({ value, name, onStep, small }: { value: number; name: string; onStep: (by: number) => void; small?: boolean }) {
  return (
    <div className={small ? 'stepper small' : 'stepper'} role="group" aria-label={name}>
      <button type="button" aria-label={`One less for ${name}`} disabled={value === 0} onClick={() => onStep(-1)}>
        <i aria-hidden="true" />
      </button>
      <output className="num">{value}</output>
      <button type="button" aria-label={`One more for ${name}`} onClick={() => onStep(1)}>
        <i className="plus" aria-hidden="true" />
      </button>
    </div>
  )
}
