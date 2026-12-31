import { squadOf } from '../shared/formations'
import { resolver } from '../shared/knockout'
import { addMinutes, knockoutPlan, scheduleGroups, timeKnockouts } from '../shared/schedule'
import type { FormationId, KitPattern, Line, Match, Player, Registration } from '../shared/types'

/**
 * Made-up teams for the preview and for trying things locally. The names are
 * invented, the addresses use example.com, and the mobiles are numbers the
 * ACMA reserves for fiction.
 */
export type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>

type SampleTeam = [name: string, base: string, trim: string, pattern: KitPattern, formation: FormationId, subs: number]

const TEAMS: SampleTeam[] = [
  ['Coastal Kings', '#2553d6', '#f8cb1c', 'plain', '2-3-1', 3],
  ['Escarpment XI', '#128a4a', '#f4f5f1', 'hoops', '3-2-1', 2],
  ['The Nutmegs', '#f0701e', '#17181a', 'plain', '2-1-2-1', 3],
  ['Lighthouse Athletic', '#f4f5f1', '#d3222a', 'stripes', '2-3-1', 3],
  ['Blue Mile Rovers', '#74bdee', '#152450', 'sash', '2-2-2', 1],
  ['Stoppage Time', '#17181a', '#f07fb0', 'plain', '2-3-1', 2],
  ['Flagstaff Town', '#74152a', '#74bdee', 'halves', '3-1-2', 3],
  ['Sunday Legends', '#f8cb1c', '#17181a', 'stripes', '2-3-1', 3],
  ['Late Tackles', '#5d2c96', '#f4f5f1', 'plain', '3-2-1', 0],
  ['Midnight FC', '#152450', '#74bdee', 'stripes', '2-1-2-1', 2],
  ['Kick and Hope', '#d3222a', '#f4f5f1', 'halves', '2-3-1', 3],
  ['Offside Trap', '#f07fb0', '#17181a', 'hoops', '2-2-2', 1],
]

const FIRST = 'Ana Ben Cai Dev Eli Finn Gus Hana Ivo Jas Kai Leo Mia Noor Omar Priya Quin Rosa Sam Tariq Uma Vik Wes Yuki Zane'.split(' ')
const LAST = 'Ruiz Cole Morgan Shah Ward Ortiz Hale Lee Petrov Kaur Nguyen Rossi Khan Silva Webb Tran Costa Haddad Park Novak Byrne Rahman Lind'.split(' ')
const MOBILES = '570006 570156 570157 570158 570159 570110 570313 570737 571266 571491 571804 572549'.split(' ')
const NUMBERS = [1, 3, 2, 11, 8, 7, 9, 10, 14, 17]
const BENCH: Line[] = ['MID', 'DEF', 'FWD']

const person = (n: number) => `${FIRST[(n * 7) % FIRST.length]} ${LAST[(n * 5) % LAST.length]}`

function entry(index: number) {
  const [teamName, base, trim, pattern, formation, subs] = TEAMS[index]!
  const players = Array.from({ length: 7 + subs }, (_, i) => ({
    name: person(index * 10 + i),
    number: index === 8 && i > 2 ? '' : NUMBERS[i],
  }))
  return {
    key: crypto.randomUUID(),
    captain: {
      name: players[(index % 6) + 1]!.name,
      email: `${teamName.toLowerCase().replace(/\W+/g, '.')}@example.com`,
      mobile: `0491${MOBILES[index]}`,
    },
    sheet: {
      teamName,
      kit: { base, trim, pattern },
      formation,
      starters: players.slice(0, 7),
      subs: players.slice(7).map((player, i) => ({ ...player, line: BENCH[i] })),
    },
    agreed: true,
  }
}

/** Registers teams, and marks the first `paid` of them as paid. */
export async function addTeams(call: Call, count: number, paid: number) {
  await Promise.all(Array.from({ length: count }, (_, i) => call('POST', 'register', entry(i))))
  const { teams } = await call<{ teams: Registration[] }>('GET', 'organiser')
  const byName = new Map(teams.map((team) => [team.sheet.teamName, team.id]))
  const ids = TEAMS.slice(0, count).map(([name]) => byName.get(name)!)
  await Promise.all(ids.slice(0, paid).map((id) => call('PATCH', `organiser/teams/${id}`, { status: 'confirmed' })))
  return ids
}

/** Places on the team sheet, so that forwards score most of the goals. */
const SCORERS = [6, 4, 6, 5, 3, 6, 2, 6, 4, 1]

/** Who scored, who was booked and who played best in the match numbered `n`. */
function reportOn(n: number, squads: [Player[], Player[]], scores: [number, number]) {
  const sides = squads.map((squad, side) => ({
    goals: Array.from({ length: scores[side]! }, (_, goal) => {
      const turn = n * 3 + side * 5 + goal * 7
      if (n === 8 && goal === 1) return { by: 'own', assist: null }
      return { by: squad[SCORERS[turn % 10]!], assist: turn % 4 ? squad[SCORERS[(turn + 3) % 10]!] : null }
    }),
    yellow: n % 4 === side ? [squad[2 + (n % 3)]] : [],
    red: n === 5 && side ? [squad[1]] : [],
  }))
  const better = scores[0] >= scores[1] ? 0 : 1
  const best: Player | null = (scores[0] + scores[1] ? squads[better][SCORERS[n % 10]!] : squads[0][0]) ?? null
  return { home: sides[0], away: sides[1], best }
}

/** Four groups of three, all played, with the knockouts under way. */
export async function playMatchDay(call: Call, ids: string[]) {
  const groups: Record<string, string[]> = { A: [], B: [], C: [], D: [] }
  ids.forEach((id, i) => groups['ABCD'[i % 4]!]!.push(id))
  await call('PUT', 'organiser/groups', {
    groups: Object.fromEntries(Object.entries(groups).flatMap(([group, list]) => list.map((id) => [id, group]))),
  })
  const draft = scheduleGroups(groups, { start: '10:00', gap: 30, pitches: 2 })
  const played = await call<Match[]>('POST', 'organiser/matches', { replace: 'group', matches: draft })
  const scores = [[2, 1], [0, 0], [3, 1], [1, 2], [4, 0], [1, 1], [2, 0], [0, 1], [2, 2], [3, 2], [1, 0], [0, 2]]
  const { teams } = await call<{ teams: Registration[] }>('GET', 'organiser')
  const squadFor = (id: string | null) => squadOf(teams.find((team) => team.id === id)!.sheet)
  const finish = (match: Match, n: number, home: string | null, away: string | null, result: Partial<Match>) => {
    const report = reportOn(n, [squadFor(home), squadFor(away)], [result.homeScore!, result.awayScore!])
    if (result.final === false) report.best = null
    return call('PATCH', `organiser/matches/${match.id}`, { final: true, ...result, report })
  }
  await Promise.all(
    played.map((match, i) => {
      const [homeScore, awayScore] = scores[i % scores.length]!
      return finish(match, i, match.home.teamId, match.away.teamId, { homeScore, awayScore })
    }),
  )
  const bracket = timeKnockouts(knockoutPlan(['A', 'B', 'C', 'D'], 8)!, {
    start: addMinutes(draft.at(-1)!.time, 30),
    gap: 30,
    pitches: 2,
  })
  const all = await call<Match[]>('POST', 'organiser/matches', { replace: 'knockout', matches: bracket })
  const knockouts = all.filter((match) => match.stage !== 'group')
  const results = [
    { homeScore: 2, awayScore: 0 },
    { homeScore: 1, awayScore: 1, homePens: 4, awayPens: 3 },
    { homeScore: 0, awayScore: 1 },
    { homeScore: 3, awayScore: 2 },
    { homeScore: 1, awayScore: 0, final: false },
  ]
  // The semi-final needs the winners of the quarter-finals before it.
  for (const round of [knockouts.slice(0, 4), knockouts.slice(4, 5)]) {
    const { matches } = await call<{ matches: Match[] }>('GET', 'organiser')
    const resolve = resolver(teams.map(({ id, sheet, group }) => ({ id, name: sheet.teamName, group })), matches)
    await Promise.all(
      round.map((match) => {
        const n = knockouts.indexOf(match)
        return finish(match, played.length + n, resolve(match.home), resolve(match.away), results[n]!)
      }),
    )
  }
}
