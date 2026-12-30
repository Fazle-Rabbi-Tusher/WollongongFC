import { GROUP_NAMES, knockoutPlan, ORDINALS, STAGE_NAMES } from './schedule'
import { compareAcross, level, tables, type Row, type Table, type TableTeam } from './standings'
import type { Match, Settings, Side } from './types'

/** "Semi-final 2", "Final", or "Group A". */
export function matchTitle(match: Match, matches: Match[]): string {
  if (match.stage === 'group') {
    const several = matches.some((other) => other.stage === 'group' && other.group !== match.group)
    return match.group && several ? `Group ${match.group}` : STAGE_NAMES.group
  }
  const same = matches.filter((other) => other.stage === match.stage).sort((a, b) => a.seq - b.seq)
  const name = STAGE_NAMES[match.stage]
  return same.length > 1 ? `${name} ${same.findIndex((other) => other.id === match.id) + 1}` : name
}

export function winnerSide(match: Match): 'home' | 'away' | null {
  if (!match.final || match.homeScore === null || match.awayScore === null) return null
  if (match.homeScore !== match.awayScore) return match.homeScore > match.awayScore ? 'home' : 'away'
  if (match.homePens === null || match.awayPens === null || match.homePens === match.awayPens) return null
  return match.homePens > match.awayPens ? 'home' : 'away'
}

/** The top `each` of every group go through, then the `best` of the teams one place below them. */
export function places(groups: number, size: number): { each: number; best: number } {
  const each = groups ? Math.floor(size / groups) : 0
  return each ? { each, best: size - each * groups } : { each: 0, best: 0 }
}

/** Whether groups of these sizes can fill the knockouts. */
export function canFill(sizes: number[], size: number): boolean {
  const { each, best } = places(sizes.length, size)
  return each > 0 && sizes.every((teams) => teams >= each) && sizes.filter((teams) => teams > each).length >= best
}

/** The knockouts as they stand in the settings, to show before the organisers create any matches. */
export function plannedKnockouts({ groups, knockout, maxTeams }: Pick<Settings, 'groups' | 'knockout' | 'maxTeams'>): Match[] {
  const sizes = Array.from({ length: groups }, (_, i) => Math.floor((maxTeams + i) / groups))
  const plan = canFill(sizes, knockout) ? knockoutPlan(GROUP_NAMES.slice(0, groups), knockout) : null
  return (plan ?? []).map((tie, seq) => ({
    ...tie,
    id: `plan${seq}`,
    seq,
    group: null,
    time: '',
    pitch: '',
    homeScore: null,
    awayScore: null,
    homePens: null,
    awayPens: null,
    final: false,
  }))
}

/** "The top 2 in each group and the 2 best 3rd-placed teams go through to the quarter-finals." */
export function whoGoesThrough(groups: number, size: number): string {
  const { each, best } = places(groups, size)
  if (!each) return ''
  const to = `through to the ${({ 2: 'final', 4: 'semi-finals', 8: 'quarter-finals' } as Record<number, string>)[size]}.`
  if (groups === 1) return `The top ${size} go ${to}`
  const top = each === 1 ? 'The winner of each group' : `The top ${each} in each group`
  if (!best) return `${top} ${each === 1 ? 'goes' : 'go'} ${to}`
  return `${top} and the ${best === 1 ? 'best' : `${best} best`} ${ORDINALS[each]}-placed ${best === 1 ? 'team' : 'teams'} go ${to}`
}

/** Teams in a place that goes through, as things stand. Anyone level with the first team missing out is left off. */
export function goingThrough(all: Table[], size: number): Set<string> {
  const { each, best } = places(all.length, size)
  const started = all.filter((table) => table.group !== null && table.rows.some((row) => row.played))
  const top = started.flatMap(({ rows }) => rows.slice(0, each).filter((row) => !rows[each] || !level(row, rows[each])))
  const next = started.flatMap(({ rows }) => rows[each] ?? []).sort(compareAcross)
  const lucky = next.slice(0, best).filter((row) => !next[best] || compareAcross(row, next[best]) < 0)
  return new Set([...top, ...lucky].map((row) => row.teamId))
}

/** "1st Group A", "3rd Group B/C", or "1st place" when there is only one group. */
const PLACE = /^(\d\w\w)(?: Group (\w(?:\/\w)*)| place)$/

/**
 * Works out who fills a knockout place from its label. "1st Group A" is known
 * once every match in that group is finished, "Winner Semi-final 1" once that
 * match is. A place the table rules cannot separate stays open, so the
 * organisers decide it by choosing the team themselves.
 */
export function resolver(teams: TableTeam[], matches: Match[]) {
  const all = tables(teams, matches)
  const byTitle = new Map(matches.map((match) => [matchTitle(match, matches), match]))
  const groupOf = new Map(teams.map((team) => [team.id, team.group]))

  /** Final tables only. A group still being played is missing here. */
  const finished = new Map<string | null, Row[]>()
  for (const { group, rows } of all) {
    const played = matches.filter((match) => match.stage === 'group' && (all.length === 1 || match.group === group))
    if (played.length && played.every((match) => match.final)) finished.set(group, rows)
  }
  const tied = (rows: Row[], index: number) =>
    [rows[index - 1], rows[index + 1]].some((other) => other && level(other, rows[index]!))

  /** Places like "3rd Group B/C", which depend on every group they name. */
  const shared = new Map<string, string>()
  const slots = matches
    .filter((match) => match.stage !== 'group')
    .flatMap((match) => [
      { label: match.home.label, rival: match.away.label },
      { label: match.away.label, rival: match.home.label },
    ])
    .flatMap(({ label, rival }) => {
      const place = PLACE.exec(label)
      return place?.[2]?.includes('/') ? [{ label, rival, index: ORDINALS.indexOf(place[1]!), groups: place[2].split('/') }] : []
    })

  /** Hands out the teams so that nobody meets their own group. */
  const deal = (open: typeof slots, pool: Row[]): string[] | null => {
    const [slot, ...others] = open
    if (!slot) return []
    const rivalGroup = groupOf.get(shared.get(slot.rival) ?? '')
    for (const group of slot.groups) {
      const row = pool.find((candidate) => groupOf.get(candidate.teamId) === group)
      if (!row || group === rivalGroup) continue
      const rest = deal(others, pool.filter((candidate) => candidate !== row))
      if (rest) return [row.teamId, ...rest]
    }
    return null
  }

  // Lower places first, because group winners make way for them.
  for (const index of [...new Set(slots.map((slot) => slot.index))].sort((a, b) => b - a)) {
    const open = slots.filter((slot) => slot.index === index)
    const groups = [...new Set(open.flatMap((slot) => slot.groups))]
    if (!groups.every((group) => finished.has(group))) continue
    const ranked = groups.flatMap((group) => finished.get(group)![index] ?? []).sort(compareAcross)
    const through = ranked.slice(0, open.length)
    const firstOut = ranked[open.length]
    if (firstOut && compareAcross(through.at(-1)!, firstOut) === 0) continue
    if (through.some((row) => tied(finished.get(groupOf.get(row.teamId)!)!, index))) continue
    deal(open, through)?.forEach((teamId, i) => shared.set(open[i]!.label, teamId))
  }

  const resolve = (side: Side, depth = 0): string | null => {
    if (side.teamId) return side.teamId
    if (depth > 6) return null

    const place = PLACE.exec(side.label)
    if (place) {
      const label = place[2]
      if (label?.includes('/')) return shared.get(side.label) ?? null
      const rows = label ? finished.get(label) : all.length === 1 ? finished.get(all[0]!.group) : undefined
      const index = ORDINALS.indexOf(place[1]!)
      return rows?.[index] && !tied(rows, index) ? rows[index].teamId : null
    }

    const from = /^(Winner|Loser) (.+)$/.exec(side.label)
    const source = from && byTitle.get(from[2]!)
    if (!source) return null
    const winner = winnerSide(source)
    if (!winner) return null
    const wanted = from[1] === 'Winner' ? winner : winner === 'home' ? 'away' : 'home'
    return resolve(source[wanted], depth + 1)
  }
  return (side: Side) => resolve(side)
}
