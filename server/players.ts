import { squadOf } from '../shared/formations'
import type { Goal, Match, Player, PlayerRef, Registration, Report, Side, SideReport, TeamSheet } from '../shared/types'
import { nameKey } from '../shared/validation'

const mapPlayers = (sheet: TeamSheet, change: <T extends Player>(player: T, index: number) => T): TeamSheet => ({
  ...sheet,
  starters: sheet.starters.map((player, i) => player && change(player, i)),
  subs: sheet.subs.map((player, i) => change(player, sheet.starters.length + i)),
})

/** Teams that registered before players had ids get the same ones on every read. */
export const withPlayerIds = (team: Registration): Registration => ({
  ...team,
  sheet: mapPlayers(team.sheet, (player, i) => (player.id ? player : { ...player, id: `${team.id}-${i}` })),
})

/** How many letters to add, drop or change to get from one word to the other. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1]))
    }
    row = next
  }
  return row[b.length]!
}

/** "Ali" and "Ali Khan", or "Mohamed" and "Mohammed": more likely one person's name put right than somebody new. */
function alike(first: string, second: string): boolean {
  const [a, b] = [nameKey(first), nameKey(second)]
  return a.includes(b) || b.includes(a) || lettersApart(a, b) <= Math.floor(Math.min(a.length, b.length) / 4)
}

/** Gives everyone on a sheet an id. Players who were on it before keep theirs, wherever they now play. */
export function identify(sheet: TeamSheet, before: Player[] = []): TeamSheet {
  const players = squadOf(sheet)
  const left = [...before]
  const ids = new Map<Player, string>()
  const match = (same: (player: Player, old: Player) => boolean) => {
    for (const player of players) {
      const index = ids.has(player) ? -1 : left.findIndex((old) => same(player, old))
      if (index >= 0) ids.set(player, left.splice(index, 1)[0]!.id)
    }
  }
  // The surest match goes first, for squads where two players share a name.
  match((player, old) => nameKey(player.name) === nameKey(old.name) && player.number === old.number)
  match((player, old) => nameKey(player.name) === nameKey(old.name))
  match((player, old) => alike(player.name, old.name))
  return mapPlayers(sheet, (player) => ({ ...player, id: ids.get(player) ?? crypto.randomUUID().slice(0, 13) }))
}

type Known = Map<string, PlayerRef>
const refsIn = ({ home, away, best }: Report) =>
  [home, away].flatMap(({ goals, yellow, red }) => [...goals.flatMap(({ by, assist }) => [by, assist]), ...yellow, ...red]).concat(best)

/** Everyone who can go in a report: all the squads, and anyone already in it who has since left theirs. */
function knownPlayers(teams: Registration[], current?: Report): Known {
  const known: Known = new Map()
  for (const who of current ? refsIn(current) : []) if (who && who !== 'own') known.set(who.id, who)
  for (const team of teams) {
    for (const { id, name } of squadOf(team.sheet)) known.set(id, { id, teamId: team.id, name })
  }
  return known
}

/** Puts new parts into a report, trusting only the player ids it is sent. Returns nothing if there is nothing to keep. */
export function readReport(
  input: unknown,
  match: Pick<Match, 'home' | 'away' | 'homeScore' | 'awayScore'>,
  teams: Registration[],
  current?: Report,
): Report | undefined {
  if (match.homeScore === null) return undefined
  const known = knownPlayers(teams, current)
  const raw = { ...current, ...(input as Partial<Report> | undefined) }
  /** Drops players of a team that turned out not to be playing. */
  const read = (value: unknown, sides: Side[]): PlayerRef | null => {
    const who = known.get((value as PlayerRef | null)?.id ?? '')
    return who && sides.some(({ teamId }) => !teamId || teamId === who.teamId) ? who : null
  }
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value.slice(0, 99) : [])
  const readSide = (side: 'home' | 'away'): SideReport => {
    const { goals, yellow, red } = (raw[side] ?? {}) as Partial<SideReport>
    const player = (value: unknown) => read(value, [match[side]])
    const players = (value: unknown) => list(value).map(player).filter((who) => who !== null)
    return {
      goals: list(goals)
        .slice(0, match[`${side}Score`] ?? 0)
        .map((value): Goal => {
          const goal = value as Partial<Goal> | null
          if (goal?.by === 'own') return { by: 'own', assist: null }
          const by = player(goal?.by)
          const assist = by && player(goal?.assist)
          return { by, assist: assist?.id === by?.id ? null : assist }
        }),
      yellow: players(yellow),
      red: players(red),
    }
  }
  const report: Report = { home: readSide('home'), away: readSide('away'), best: read(raw.best, [match.home, match.away]) }
  return refsIn(report).some(Boolean) ? report : undefined
}

/** Takes out the players of any team that is not on the public site. Their goals still count for the score. */
export function publicReport(report: Report | undefined, shown: Set<string>): Report | undefined {
  if (!report) return undefined
  const keep = (who: PlayerRef | null) => (who && shown.has(who.teamId) ? who : null)
  const side = ({ goals, yellow, red }: SideReport): SideReport => ({
    goals: goals.map(({ by, assist }) => ({ by: by === 'own' ? by : keep(by), assist: keep(assist) })),
    yellow: yellow.filter(keep),
    red: red.filter(keep),
  })
  return { home: side(report.home), away: side(report.away), best: keep(report.best) }
}
