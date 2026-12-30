import { squadOf } from './formations'
import { resolver } from './knockout'
import type { Goal, Match, Player, PlayerRef, PublicTeam, Report, SideReport, StatId } from './types'

/** In the order they appear on the Stats page. */
export const STATS: StatId[] = ['goals', 'assists', 'best', 'cleanSheets', 'teamGoals', 'cards']

export const STAT_NAMES: Record<StatId, string> = {
  goals: 'Top scorers',
  assists: 'Assists',
  best: 'Player of the match',
  cleanSheets: 'Clean sheets',
  teamGoals: 'Team goals',
  cards: 'Cards',
}

const emptySide = (): SideReport => ({ goals: [], yellow: [], red: [] })
export const emptyReport = (): Report => ({ home: emptySide(), away: emptySide(), best: null })

type Tally = Record<'goals' | 'assists' | 'best' | 'yellow' | 'red', number>
export interface PlayerTally extends Tally {
  who: PlayerRef
}

/** What each player has done so far, by player id. Goals and cards count while a match is still in play. */
export function playerTallies(matches: Match[]): Map<string, PlayerTally> {
  const tallies = new Map<string, PlayerTally>()
  const add = (who: PlayerRef | null, what: keyof Tally) => {
    if (!who) return
    const tally = tallies.get(who.id) ?? { who, goals: 0, assists: 0, best: 0, yellow: 0, red: 0 }
    tally[what]++
    tallies.set(who.id, tally)
  }
  for (const { report, final } of matches) {
    if (!report) continue
    for (const { goals, yellow, red } of [report.home, report.away]) {
      for (const { by, assist } of goals) {
        if (by !== 'own') add(by, 'goals')
        add(assist, 'assists')
      }
      for (const who of yellow) add(who, 'yellow')
      for (const who of red) add(who, 'red')
    }
    if (final) add(report.best, 'best')
  }
  return tallies
}

export interface Leader {
  key: string
  /** Leaders level with each other share a place. */
  place: number
  name: string
  team: PublicTeam
  /** Null for a whole team, or someone who is no longer on the team sheet. */
  player: Player | null
  count: number
  /** Only on the list of cards. */
  yellow?: number
  red?: number
}

/** Everyone on one of the lists, best first. Teams that are not on the public site are left out. */
export function leaders(stat: StatId, teams: PublicTeam[], matches: Match[]): Leader[] {
  const byId = new Map(teams.map((team) => [team.id, team]))
  const rows: Omit<Leader, 'place'>[] = []

  if (stat === 'cleanSheets' || stat === 'teamGoals') {
    for (const team of teams) {
      const keeper = stat === 'cleanSheets' ? (team.starters[0] ?? null) : null
      rows.push({ key: team.id, name: keeper?.name ?? team.name, team, player: keeper, count: 0 })
    }
    const rowOf = new Map(rows.map((row) => [row.key, row]))
    const resolve = resolver(teams, matches)
    for (const { home, away, homeScore, awayScore, final } of matches) {
      if (homeScore === null || awayScore === null) continue
      for (const [side, scored, conceded] of [[home, homeScore, awayScore], [away, awayScore, homeScore]] as const) {
        const row = rowOf.get(resolve(side) ?? '')
        if (row) row.count += stat === 'teamGoals' ? scored : Number(final && conceded === 0)
      }
    }
  } else {
    for (const { who, ...tally } of playerTallies(matches).values()) {
      const team = byId.get(who.teamId)
      if (!team) continue
      const player = squadOf(team).find(({ id }) => id === who.id) ?? null
      const row = { key: who.id, name: player?.name ?? who.name, team, player }
      // A red card weighs as much as three yellows, as in FIFA's fair play table.
      if (stat === 'cards') rows.push({ ...row, count: tally.red * 3 + tally.yellow, yellow: tally.yellow, red: tally.red })
      else rows.push({ ...row, count: tally[stat] })
    }
  }

  const ranked = rows
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  return ranked.map((row) => ({ ...row, place: ranked.findIndex(({ count }) => count === row.count) + 1 }))
}

/** Everyone's name as it is on the team sheets now, by player id. */
export const namesOn = (sheets: Pick<PublicTeam, 'starters' | 'subs'>[]) =>
  new Map(sheets.flatMap((sheet) => squadOf(sheet).map(({ id, name }) => [id, name] as const)))

/** "Ana Ruiz (2), Ben Cole, own goal". Goals that nobody has put a name to are left out. */
export function scorerText(goals: Goal[], names: Map<string, string>): string {
  const counts = new Map<string, number>()
  let own = 0
  for (const { by } of goals) {
    if (by === 'own') own++
    else if (by) {
      counts.set(by.id, (counts.get(by.id) ?? 0) + 1)
      if (!names.has(by.id)) names = new Map(names).set(by.id, by.name)
    }
  }
  const scorers = [...counts].map(([id, count]) => (count > 1 ? `${names.get(id)} (${count})` : names.get(id)))
  if (own) scorers.push(own > 1 ? `${own} own goals` : scorers.length ? 'own goal' : 'Own goal')
  return scorers.join(', ')
}
