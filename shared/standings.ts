import type { Match } from './types'

export interface Row {
  teamId: string
  played: number
  won: number
  drawn: number
  lost: number
  for: number
  against: number
  difference: number
  points: number
  /** Oldest first. */
  form: ('W' | 'D' | 'L')[]
}

export interface TableTeam {
  id: string
  name: string
  group: string | null
}

export const TIEBREAK = 'Ranked on points, then goal difference, then goals scored.'

export const byKickoff = (a: Match, b: Match) =>
  (a.time || '99:99').localeCompare(b.time || '99:99') || a.seq - b.seq

/** Ranks teams on their finished group matches against each other. */
export function standings(teams: TableTeam[], matches: Match[]): Row[] {
  const rows = new Map<string, Row>(
    teams.map((team) => [
      team.id,
      { teamId: team.id, played: 0, won: 0, drawn: 0, lost: 0, for: 0, against: 0, difference: 0, points: 0, form: [] },
    ]),
  )
  for (const match of [...matches].sort(byKickoff)) {
    if (match.stage !== 'group' || !match.final || match.homeScore === null || match.awayScore === null) continue
    const home = rows.get(match.home.teamId ?? '')
    const away = rows.get(match.away.teamId ?? '')
    if (!home || !away) continue
    const add = (row: Row, scored: number, conceded: number) => {
      const result = scored > conceded ? 'W' : scored < conceded ? 'L' : 'D'
      row.played++
      row.for += scored
      row.against += conceded
      row.difference = row.for - row.against
      row[result === 'W' ? 'won' : result === 'D' ? 'drawn' : 'lost']++
      row.points += result === 'W' ? 3 : result === 'D' ? 1 : 0
      row.form.push(result)
    }
    add(home, match.homeScore, match.awayScore)
    add(away, match.awayScore, match.homeScore)
  }
  const names = new Map(teams.map((team) => [team.id, team.name]))
  return [...rows.values()].sort(
    (a, b) => compare(a, b) || names.get(a.teamId)!.localeCompare(names.get(b.teamId)!, 'en', { sensitivity: 'base' }),
  )
}

const compare = (a: Row, b: Row) => b.points - a.points || b.difference - a.difference || b.for - a.for

/** True if two rows cannot be separated by the table rules. */
export const level = (a: Row, b: Row) => compare(a, b) === 0

/** Ranks teams from different groups. Uses averages per match, because groups can differ in size. */
export function compareAcross(a: Row, b: Row): number {
  const [playedA, playedB] = [Math.max(1, a.played), Math.max(1, b.played)]
  return (
    b.points * playedA - a.points * playedB ||
    b.difference * playedA - a.difference * playedB ||
    b.for * playedA - a.for * playedB
  )
}

export interface Table {
  /** Null while no groups have been drawn. */
  group: string | null
  rows: Row[]
}

/** One table per group, or a single table before the draw. */
export function tables(teams: TableTeam[], matches: Match[]): Table[] {
  const groups = [...new Set(teams.map((team) => team.group).filter((group) => group !== null))].sort()
  if (!groups.length) return [{ group: null, rows: standings(teams, matches) }]
  return groups.map((group) => ({
    group,
    rows: standings(
      teams.filter((team) => team.group === group),
      matches,
    ),
  }))
}
