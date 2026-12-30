import { useId, useState } from 'react'
import { formatTime, isTime, plural } from '../../shared/format'
import { canFill, whoGoesThrough } from '../../shared/knockout'
import {
  addMinutes,
  drawGroups,
  GROUP_NAMES,
  knockoutPlan,
  scheduleGroups,
  STAGE_NAMES,
  timeKnockouts,
  type DraftMatch,
  type Timing,
} from '../../shared/schedule'
import type { Match, Registration, Settings } from '../../shared/types'
import { KNOCKOUT_SIZES } from '../../shared/validation'
import { Kit } from '../art/Kit'
import { ActionButton } from './ActionButton'
import { useOrganiser } from './context'
import { SavingSelect } from './SavingSelect'

/** Groups first, then the group matches, then the knockouts. Each step builds on the one before. */
export function Draw() {
  const teams = useOrganiser().data.teams.filter((team) => team.status === 'confirmed')
  return (
    <>
      <h1 className="title">Draw</h1>
      <Groups teams={teams} />
      <GroupMatches teams={teams} />
      <Knockouts teams={teams} />
    </>
  )
}

const byGroup = (teams: Registration[]) => {
  const groups: Record<string, string[]> = {}
  for (const team of teams) if (team.group) (groups[team.group] ??= []).push(team.id)
  return groups
}

/** "3 in each", or "2 or 3 in each". */
const perGroup = (teams: number, groups: number) => {
  const small = Math.floor(teams / groups)
  return `${teams % groups ? `${small} or ${small + 1}` : small} in each`
}

function Groups({ teams }: { teams: Registration[] }) {
  const { data, send } = useOrganiser()
  const { groups: count, maxTeams } = data.settings
  const id = useId()
  const names = GROUP_NAMES.slice(0, count)
  const waiting = teams.filter((team) => !team.group)
  const drawn = waiting.length < teams.length
  const enough = teams.length >= count * 2
  const hasMatches = data.matches.some((match) => match.stage === 'group')

  const draw = () =>
    send(
      'PUT',
      'groups',
      {
        groups: drawGroups(
          teams.map((team) => team.id),
          count,
        ),
      },
      'The draw is on the site.',
    )

  return (
    <section aria-labelledby="groups-title">
      <h2 id="groups-title" className="subtitle">
        Groups
      </h2>
      <div className="planner">
        <div className="field-row">
          <label htmlFor={id}>How many groups</label>
          <SavingSelect
            id={id}
            value={String(count)}
            onSave={(next) => send('PUT', 'settings', { groups: Number(next) }, `${plural(Number(next), 'group')} saved.`)}
          >
            {GROUP_NAMES.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </SavingSelect>
        </div>
        <ActionButton
          className="btn"
          onAct={draw}
          disabled={!enough}
          confirm={
            drawn
              ? {
                  question: hasMatches
                    ? 'Draw again? Teams change groups, and the group matches will need creating again.'
                    : 'Draw again? Teams change groups.',
                  yes: 'Draw again',
                }
              : undefined
          }
        >
          {count === 1 ? 'Put every team in' : drawn ? 'Draw again' : 'Draw at random'}
        </ActionButton>
      </div>
      <p className="planner-sum">
        {enough
          ? `${plural(teams.length, 'paid team')}, ${perGroup(teams.length, count)}.`
          : `${plural(teams.length, 'team')} paid so far. You can draw ${plural(count, 'group')} once ${count * 2} have paid. With all ${maxTeams} places filled there are ${perGroup(maxTeams, count)}.`}
      </p>
      {teams.length > 0 && (
        <div className={waiting.length ? 'group-boxes some-waiting' : 'group-boxes'}>
          {waiting.length > 0 && <GroupBox title="No group yet" names={names} teams={waiting} />}
          <div>
            {names.map((name) => (
              <GroupBox key={name} title={`Group ${name}`} names={names} teams={teams.filter((team) => team.group === name)} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function GroupBox({ title, names, teams }: { title: string; names: string[]; teams: Registration[] }) {
  const { send } = useOrganiser()
  return (
    <section className="group-box" aria-label={title}>
      <h3>
        {title} <span>{plural(teams.length, 'team')}</span>
      </h3>
      <ul>
        {teams.map(({ id, group, sheet }) => (
          <li key={id}>
            <Kit kit={sheet.kit} small />
            <span>{sheet.teamName}</span>
            <SavingSelect
              aria-label={`Group for ${sheet.teamName}`}
              value={group ?? ''}
              onSave={(next) =>
                send('PUT', 'groups', { groups: { [id]: next || null } }, `${sheet.teamName} ${next ? `moved to Group ${next}` : 'has no group'}.`)
              }
            >
              <option value="">No group</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  Group {name}
                </option>
              ))}
            </SavingSelect>
          </li>
        ))}
      </ul>
    </section>
  )
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Kick-off times for a batch of matches. Starts from the rhythm of the matches that are already there. */
function useTiming(old: Match[], start: string) {
  const times = [...new Set(old.map((match) => match.time).filter(Boolean))].sort()
  const gaps = times.slice(1).map((time, i) => minutes(time) - minutes(times[i]!))
  const [first, setFirst] = useState(times[0] ?? start)
  const [gap, setGap] = useState(String(gaps.length ? Math.min(...gaps) : 30))
  const [pitches, setPitches] = useState(String(old.length ? new Set(old.map((match) => match.pitch)).size : 2))
  const id = useId()
  const whole = Math.round(Number(gap))
  const timing: Timing | null = isTime(first) && whole >= 5 && whole <= 180 ? { start: first, gap: whole, pitches: Number(pitches) } : null
  const fields = (
    <>
      <div className="field-row">
        <label htmlFor={`${id}first`}>First kick-off</label>
        <input id={`${id}first`} type="time" value={first} onChange={(event) => setFirst(event.target.value)} />
      </div>
      <div className="field-row">
        <label htmlFor={`${id}gap`}>Minutes between kick-offs</label>
        <input id={`${id}gap`} inputMode="numeric" value={gap} onChange={(event) => setGap(event.target.value)} />
      </div>
      <div className="field-row">
        <label htmlFor={`${id}pitches`}>Pitches</label>
        <select id={`${id}pitches`} value={pitches} onChange={(event) => setPitches(event.target.value)}>
          {['1', '2', '3', '4', '5', '6'].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </div>
    </>
  )
  return { timing, fields }
}

/** "12 matches, last kick-off 12:30pm." plus a warning if that runs late. */
function Summary({ matches, timing, settings }: { matches: DraftMatch[]; timing: Timing; settings: Settings }) {
  const last = matches.at(-1)!.time
  const late = isTime(settings.endTime) && (minutes(last) < minutes(timing.start) || minutes(last) + timing.gap > minutes(settings.endTime))
  return (
    <p className={late ? 'planner-sum late' : 'planner-sum'}>
      {plural(matches.length, 'match', 'matches')}, last kick-off {formatTime(last)}.
      {late && ` That runs past your ${formatTime(settings.endTime)} finish.`}
    </p>
  )
}

const replaceQuestion = (old: Match[], what: string, yes = 'Replace') => {
  if (!old.length) return undefined
  const scored = old.filter((match) => match.homeScore !== null).length
  return {
    question: `${yes} the ${plural(old.length, `${what} match`, `${what} matches`)} already there?${scored ? ` That wipes ${plural(scored, 'score')}.` : ''}`,
    yes,
  }
}

function GroupMatches({ teams }: { teams: Registration[] }) {
  const { data, send } = useOrganiser()
  const old = data.matches.filter((match) => match.stage === 'group')
  const { timing, fields } = useTiming(old, data.settings.startTime || '10:00')
  const groups = byGroup(teams)
  const lonely = Object.keys(groups).find((group) => groups[group]!.length < 2)
  const matches = timing && Object.keys(groups).length && !lonely ? scheduleGroups(groups, timing) : []

  const groupOf = new Map(teams.map((team) => [team.id, team.group]))
  const sides = old.flatMap((match) => [match.home, match.away].map(({ teamId }) => ({ teamId, group: match.group })))
  const stale =
    old.length > 0 &&
    (sides.some(({ teamId, group }) => teamId && groupOf.get(teamId) !== group) ||
      teams.some((team) => team.group && !sides.some(({ teamId }) => teamId === team.id)))

  return (
    <section aria-labelledby="group-matches-title">
      <h2 id="group-matches-title" className="subtitle">
        Group matches
      </h2>
      {stale && <p className="form-problem">The groups have changed since these matches were made. Create them again.</p>}
      {!Object.keys(groups).length ? (
        <p>Draw the groups first.</p>
      ) : lonely ? (
        <p>Group {lonely} has only one team. Move another team into it.</p>
      ) : (
        <>
          <div className="planner">
            {fields}
            <ActionButton
              className="btn"
              disabled={!matches.length}
              confirm={replaceQuestion(old, 'group')}
              onAct={() => send('POST', 'matches', { replace: 'group', matches }, 'Group matches are on the site.')}
            >
              {old.length ? 'Create again' : 'Create group matches'}
            </ActionButton>
          </div>
          {timing && matches.length > 0 && <Summary matches={matches} timing={timing} settings={data.settings} />}
          <p className="field-hint">Everyone plays the rest of their group once. No team plays two at once.</p>
        </>
      )}
    </section>
  )
}

const STARTS: Record<number, string> = {
  8: 'Quarter-finals, 8 teams',
  4: 'Semi-finals, 4 teams',
  2: 'The final, 2 teams',
  0: 'No knockouts',
}

function Knockouts({ teams }: { teams: Registration[] }) {
  const { data, send } = useOrganiser()
  const { knockout } = data.settings
  const old = data.matches.filter((match) => match.stage !== 'group')
  const lastGroup = data.matches
    .filter((match) => match.stage === 'group')
    .map((match) => match.time)
    .sort()
    .at(-1)
  const { timing, fields } = useTiming(old, lastGroup ? addMinutes(lastGroup, 30) : '14:00')
  const [third, setThird] = useState(old.some((match) => match.stage === 'third'))
  const id = useId()

  const groups = byGroup(teams)
  const names = Object.keys(groups).sort()
  const count = names.length || data.settings.groups
  const fits = names.length > 0 && canFill(Object.values(groups).map((list) => list.length), knockout)
  const plan = fits ? knockoutPlan(names, knockout, third) : null
  const matches = plan && timing ? timeKnockouts(plan, timing) : []
  const rounds = [...new Set(matches.map((match) => match.stage))].map((stage) => {
    const size = matches.filter((match) => match.stage === stage).length
    return size > 1 ? `${size} ${STAGE_NAMES[stage].toLowerCase()}s` : stage === 'third' ? 'a match for third place' : 'the final'
  })

  return (
    <section aria-labelledby="knockouts-title">
      <h2 id="knockouts-title" className="subtitle">
        Knockouts
      </h2>
      <div className="planner">
        <div className="field-row">
          <label htmlFor={id}>Start with</label>
          <SavingSelect
            id={id}
            value={String(knockout)}
            onSave={(next) => send('PUT', 'settings', { knockout: Number(next) }, 'Knockout format saved.')}
          >
            {KNOCKOUT_SIZES.filter((size) => !size || size >= count).map((size) => (
              <option key={size} value={size}>
                {STARTS[size]}
              </option>
            ))}
          </SavingSelect>
        </div>
        {plan && fields}
      </div>
      {knockout > 0 && <p className="planner-sum">{whoGoesThrough(count, knockout)}</p>}
      {plan ? (
        <>
          {knockout > 2 && (
            <label className="check">
              <input type="checkbox" checked={third} onChange={(event) => setThird(event.target.checked)} />
              Play a match for third place
            </label>
          )}
          <p>{sentence(rounds)}.</p>
          {timing && matches.length > 0 && <Summary matches={matches} timing={timing} settings={data.settings} />}
          <ActionButton
            className="btn"
            disabled={!matches.length}
            confirm={replaceQuestion(old, 'knockout')}
            onAct={() => send('POST', 'matches', { replace: 'knockout', matches }, 'Knockouts are on the site.')}
          >
            {old.length ? 'Create again' : 'Create knockouts'}
          </ActionButton>
          <p className="field-hint">
            Teams fill in by themselves as results come in.
            {count > 1 && ' Nobody meets a team from their own group in the first round.'}
          </p>
        </>
      ) : knockout === 0 ? (
        old.length > 0 ? (
          <ActionButton
            className="btn"
            confirm={replaceQuestion(old, 'knockout', 'Remove')}
            onAct={() => send('POST', 'matches', { replace: 'knockout', matches: [] }, 'Knockouts removed.')}
          >
            Remove the knockouts
          </ActionButton>
        ) : (
          <p>Whoever tops the table wins.</p>
        )
      ) : names.length ? (
        <p>These groups are too small for that. Start later, or use fewer groups.</p>
      ) : (
        <p>Draw the groups first, then create the matches here.</p>
      )}
    </section>
  )
}

/** "4 quarter-finals, 2 semi-finals, then the final" */
const sentence = (parts: string[]) => {
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, then ${parts.at(-1)}` : parts.join('')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
