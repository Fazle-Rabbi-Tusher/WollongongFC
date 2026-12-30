import { describe, expect, it } from 'vitest'
import { priceAt } from '../shared/fees'
import { formatDate, formatTimeRange, money, sydneyDate } from '../shared/format'
import { FORMATION_IDS, FORMATIONS, reshape } from '../shared/formations'
import { canFill, goingThrough, matchTitle, plannedKnockouts, resolver, whoGoesThrough } from '../shared/knockout'
import { drawGroups, GROUP_NAMES, knockoutPlan, roundRobin, scheduleGroups, timeKnockouts } from '../shared/schedule'
import { DEFAULT_SETTINGS } from '../shared/settings'
import { standings, tables } from '../shared/standings'
import type { Match, Stage } from '../shared/types'

let seq = 0
const match = (home: string, away: string, score: [number, number] | null, more: Partial<Match> = {}): Match => ({
  id: `m${++seq}`,
  seq,
  stage: 'group' as Stage,
  group: 'A',
  home: { teamId: home, label: '' },
  away: { teamId: away, label: '' },
  time: '',
  pitch: '',
  homeScore: score?.[0] ?? null,
  awayScore: score?.[1] ?? null,
  homePens: null,
  awayPens: null,
  final: score !== null,
  ...more,
})
const team = (id: string, group: string | null = 'A') => ({ id, name: id.toUpperCase(), group })

describe('entry price', () => {
  it('is $300 until the last second of 31 December in Sydney, then $400', () => {
    // Sydney is 11 hours ahead of UTC in summer.
    expect(priceAt(DEFAULT_SETTINGS, new Date('2026-12-31T12:59:59Z'))).toEqual({ amount: 300, early: true })
    expect(priceAt(DEFAULT_SETTINGS, new Date('2026-12-31T13:00:00Z'))).toEqual({ amount: 400, early: false })
  })

  it('uses the standard price when there is no early price', () => {
    const settings = { fee: 400, earlyFee: null, earlyUntil: '' }
    expect(priceAt(settings, new Date('2026-12-01T00:00:00Z'))).toEqual({ amount: 400, early: false })
  })
})

describe('dates and money', () => {
  it('formats them the way the poster does', () => {
    expect(formatDate('2027-01-23')).toBe('Saturday 23 January 2027')
    expect(formatTimeRange('10:00', '18:00')).toBe('10am to 6pm')
    expect(money(1000)).toBe('$1,000')
    expect(money(12.5)).toBe('$12.50')
    expect(sydneyDate(new Date('2027-01-22T13:30:00Z'))).toBe('2027-01-23')
  })
})

describe('formations', () => {
  it.each(FORMATION_IDS)('%s has a keeper and six outfield spots matching its name', (id) => {
    const { spots } = FORMATIONS[id]
    expect(spots).toHaveLength(7)
    expect(spots[0]!.code).toBe('GK')
    expect(new Set(spots.map((spot) => spot.code)).size).toBe(7)
    const numbers = id.split('-').map(Number)
    expect(spots.filter((spot) => spot.line === 'DEF')).toHaveLength(numbers[0]!)
    expect(spots.filter((spot) => spot.line === 'FWD')).toHaveLength(numbers.at(-1)!)
  })

  it('keeps everyone when the shape changes, and moves them sensibly', () => {
    const before = ['Gk', 'Lb', 'Rb', 'Lm', 'Cm', 'Rm', 'St']
    expect(reshape(before, '2-3-1', '3-2-1')).toEqual(['Gk', 'Lb', 'Cm', 'Rb', 'Lm', 'Rm', 'St'])
    for (const from of FORMATION_IDS) {
      for (const to of FORMATION_IDS) {
        const after = reshape(before, from, to)
        expect([...after].sort()).toEqual([...before].sort())
        expect(after[0]).toBe('Gk')
      }
    }
  })
})

describe('the table', () => {
  it('counts only finished group matches and ranks on points, difference, goals', () => {
    const teams = ['a', 'b', 'c', 'd'].map((id) => team(id))
    const rows = standings(teams, [
      match('a', 'b', [2, 0]),
      match('c', 'd', [3, 3]),
      match('a', 'c', [1, 1]),
      match('b', 'd', [0, 1]),
      match('a', 'd', [5, 0], { final: false }),
      match('b', 'c', [9, 0], { stage: 'semi', group: null }),
    ])
    expect(rows.map((row) => row.teamId)).toEqual(['a', 'd', 'c', 'b'])
    expect(rows[0]).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, for: 3, against: 1, difference: 2, points: 4 })
    expect(rows[3]!.form).toEqual(['L', 'L'])
  })

  it('splits level teams on goals scored, then name', () => {
    const teams = ['z', 'y', 'x', 'w'].map((id) => team(id))
    const rows = standings(teams, [match('z', 'y', [1, 1]), match('x', 'w', [2, 2])])
    expect(rows.map((row) => row.teamId)).toEqual(['w', 'x', 'y', 'z'])
  })

  it('is one table before the draw and one per group after it', () => {
    expect(tables([team('a', null), team('b', null)], []).map((table) => table.group)).toEqual([null])
    expect(tables([team('a', 'B'), team('b', 'A')], []).map((table) => table.group)).toEqual(['A', 'B'])
  })
})

describe('the draw and group fixtures', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => `t${i}`)

  it('deals 12 teams into even groups', () => {
    const drawn = Object.values(drawGroups(twelve, 4))
    for (const name of ['A', 'B', 'C', 'D']) expect(drawn.filter((group) => group === name)).toHaveLength(3)
  })

  it.each([3, 4, 5, 6])('a group of %i plays every pairing once', (size) => {
    const pairs = roundRobin(twelve.slice(0, size)).flat().map((pair) => [...pair].sort().join())
    expect(new Set(pairs).size).toBe((size * (size - 1)) / 2)
    expect(pairs).toHaveLength((size * (size - 1)) / 2)
  })

  it.each([
    [2, 6, 2],
    [3, 4, 2],
    [4, 3, 3],
    [4, 3, 1],
  ])('%i groups of %i on %i pitches never books a team or a pitch twice', (count, size, pitches) => {
    const groups = Object.fromEntries(
      Array.from({ length: count }, (_, g) => ['ABCD'[g]!, twelve.slice(g * size, (g + 1) * size)]),
    )
    const drafts = scheduleGroups(groups, { start: '10:00', gap: 30, pitches })
    expect(drafts).toHaveLength((count * size * (size - 1)) / 2)
    const seen = new Set<string>()
    for (const draft of drafts) {
      for (const busy of [draft.home.teamId, draft.away.teamId, draft.pitch || 'only pitch']) {
        expect(seen.has(`${draft.time} ${busy}`)).toBe(false)
        seen.add(`${draft.time} ${busy}`)
      }
    }
    expect(drafts[0]!.time).toBe('10:00')
  })
})

describe('knockouts', () => {
  const teams = [team('a1', 'A'), team('a2', 'A'), team('b1', 'B'), team('b2', 'B')]
  const semis = knockoutPlan(['A', 'B'], 4)!.map((plan) =>
    match('', '', null, { ...plan, group: null, home: { ...plan.home }, away: { ...plan.away } }),
  )
  const group = (final: boolean) => [
    match('a1', 'a2', [2, 0], { final }),
    match('b1', 'b2', [0, 1], { group: 'B' }),
  ]

  it('names and numbers each match', () => {
    expect(semis.map((semi) => matchTitle(semi, semis))).toEqual(['Semi-final 1', 'Semi-final 2', 'Final'])
  })

  it('can be shown before the draw, straight from the settings', () => {
    const plan = plannedKnockouts({ groups: 2, knockout: 8, maxTeams: 12 })
    expect(plan.map((tie) => matchTitle(tie, plan))).toEqual([
      ...[1, 2, 3, 4].map((n) => `Quarter-final ${n}`),
      ...[1, 2].map((n) => `Semi-final ${n}`),
      'Final',
    ])
    expect(plan.slice(0, 4).flatMap((tie) => [tie.home.label, tie.away.label]).sort()).toEqual(
      ['A', 'B'].flatMap((group) => ['1st', '2nd', '3rd', '4th'].map((place) => `${place} Group ${group}`)).sort(),
    )
    expect(plan.every((tie) => !tie.time && tie.homeScore === null)).toBe(true)
    expect(plannedKnockouts({ groups: 4, knockout: 0, maxTeams: 12 })).toEqual([])
    // Four teams cannot fill eight places.
    expect(plannedKnockouts({ groups: 4, knockout: 8, maxTeams: 4 })).toEqual([])
  })

  it('fills places from the table only once a group has finished', () => {
    const early = resolver(teams, [...group(false), ...semis])
    expect(early(semis[0]!.home)).toBeNull()
    expect(early(semis[0]!.away)).toBe('b1')
    const done = resolver(teams, [...group(true), ...semis])
    expect([done(semis[0]!.home), done(semis[0]!.away)]).toEqual(['a1', 'b1'])
    expect([done(semis[1]!.home), done(semis[1]!.away)]).toEqual(['b2', 'a2'])
  })

  it('sends the winner through, on penalties if needed', () => {
    const played = [
      { ...semis[0]!, homeScore: 1, awayScore: 1, homePens: 2, awayPens: 4, final: true },
      { ...semis[1]!, homeScore: 3, awayScore: 1, final: true },
      semis[2]!,
    ]
    const resolve = resolver(teams, [...group(true), ...played])
    expect([resolve(semis[2]!.home), resolve(semis[2]!.away)]).toEqual(['b1', 'b2'])
  })

  it('leaves a place open when the table cannot separate two teams', () => {
    const three = ['a1', 'a2', 'a3'].map((id) => team(id, 'A'))
    const drawn = [match('a1', 'a2', [1, 1]), match('a2', 'a3', [1, 1]), match('a1', 'a3', [1, 1])]
    expect(resolver(three, drawn)({ teamId: null, label: '1st Group A' })).toBeNull()
  })
})

describe('any number of groups', () => {
  /** Plays a whole group stage. Every result differs, so the tables always separate the teams. */
  const groupStage = (sizes: number[], seed = 1) => {
    const teams = sizes.flatMap((size, g) => Array.from({ length: size }, (_, i) => team(`${GROUP_NAMES[g]}${i}`, GROUP_NAMES[g])))
    let state = seed
    const random = (max: number) => (state = (state * 48271) % 2147483647) % max
    const matches = sizes.flatMap((_, g) => {
      const group = GROUP_NAMES[g]!
      const ids = teams.filter((one) => one.group === group).map((one) => one.id)
      return roundRobin(ids)
        .flat()
        .map(([home, away]) => match(home, away, [random(9), random(9)], { group }))
    })
    return { teams, matches }
  }
  const bracket = (groups: number, size: number, third = false) =>
    knockoutPlan(GROUP_NAMES.slice(0, groups), size, third)!.map((plan) => match('', '', null, { ...plan, group: null }))

  const shapes: [sizes: number[], through: number][] = [
    [[6], 2], [[6], 4], [[9], 8],
    [[6, 6], 2], [[6, 6], 4], [[6, 6], 8], [[6, 5], 8],
    [[4, 4, 4], 4], [[4, 4, 4], 8], [[4, 4, 3], 4], [[4, 4, 3], 8],
    [[3, 3, 3, 3], 4], [[3, 3, 3, 3], 8],
    [[3, 3, 2, 2, 2], 8], [[2, 2, 2, 2, 2, 2], 8], [[3, 3, 3, 3, 3, 3], 8],
    [[3, 3, 3, 3, 3, 3, 3], 8], [[3, 3, 3, 3, 3, 3, 3, 3], 8],
  ]

  it.each(shapes)('groups of %j send %i through, with no repeat of a group match', (sizes, size) => {
    expect(canFill(sizes, size)).toBe(true)
    let solved = 0
    for (let seed = 1; seed <= 60; seed++) {
      const { teams, matches } = groupStage(sizes, seed * 7919)
      const knockouts = bracket(sizes.length, size)
      const first = knockouts.slice(0, size / 2)
      const resolve = resolver(teams, [...matches, ...knockouts])
      const pairs = first.map((one) => [resolve(one.home), resolve(one.away)])
      // Two teams can still finish level by chance. Those places wait for the organisers.
      if (pairs.flat().includes(null)) continue
      solved++
      expect(new Set(pairs.flat()).size).toBe(size)
      expect(new Set(pairs.flat())).toEqual(goingThrough(tables(teams, matches), size))
      if (sizes.length > 1) for (const [home, away] of pairs) expect(home![0]).not.toBe(away![0])
    }
    expect(solved).toBeGreaterThan(20)
  })

  it('waits for every group before naming the best third-placed teams', () => {
    const { teams, matches } = groupStage([4, 4, 4], 5)
    const [first, ...rest] = bracket(3, 8)
    const all = (last: boolean) => [...matches.slice(0, -1), { ...matches.at(-1)!, final: last }, first!, ...rest]
    expect(first!.away.label).toBe('3rd Group B/C')
    expect(resolver(teams, all(false))(first!.home)).not.toBeNull()
    expect(resolver(teams, all(false))(first!.away)).toBeNull()
    expect(resolver(teams, all(true))(first!.away)).toMatch(/^[BC]/)
  })

  it('leaves the last place open when two third-placed teams cannot be separated', () => {
    // Every group plays out the same way, so all three thirds are level.
    const teams = ['A', 'B', 'C'].flatMap((group) => [0, 1, 2].map((i) => team(`${group}${i}`, group)))
    const matches = ['A', 'B', 'C'].flatMap((group) => [
      match(`${group}0`, `${group}1`, [2, 1], { group }),
      match(`${group}0`, `${group}2`, [3, 0], { group }),
      match(`${group}1`, `${group}2`, [1, 0], { group }),
    ])
    const knockouts = bracket(3, 8)
    const resolve = resolver(teams, [...matches, ...knockouts])
    expect(resolve(knockouts[0]!.home)).toBe('A0')
    expect(resolve(knockouts[0]!.away)).toBeNull()
    expect(goingThrough(tables(teams, matches), 8).size).toBe(6)
  })

  it('explains who goes through', () => {
    expect(whoGoesThrough(4, 8)).toBe('The top 2 in each group go through to the quarter-finals.')
    expect(whoGoesThrough(4, 4)).toBe('The winner of each group goes through to the semi-finals.')
    expect(whoGoesThrough(3, 4)).toBe('The winner of each group and the best 2nd-placed team go through to the semi-finals.')
    expect(whoGoesThrough(3, 8)).toBe('The top 2 in each group and the 2 best 3rd-placed teams go through to the quarter-finals.')
    expect(whoGoesThrough(1, 4)).toBe('The top 4 go through to the semi-finals.')
    expect(whoGoesThrough(4, 0)).toBe('')
  })

  it('knows when the groups are too small, or too many', () => {
    expect(canFill([3, 3], 8)).toBe(false)
    expect(canFill([2, 2, 2], 8)).toBe(false)
    expect(canFill([3, 3, 3, 3], 2)).toBe(false)
    expect(knockoutPlan(['A', 'B', 'C', 'D'], 2)).toBeNull()
  })

  it('uses the groups that exist, and calls a single group by place only', () => {
    expect(knockoutPlan(['A', 'C'], 4)![0]!.away.label).toBe('2nd Group C')
    expect(knockoutPlan(['A'], 4)![0]!.home.label).toBe('1st place')
    const { teams, matches } = groupStage([5], 3)
    expect(matchTitle(matches[0]!, matches)).toBe('Group stage')
    expect(resolver(teams, matches)({ teamId: null, label: '1st place' })).toBe(tables(teams, matches)[0]!.rows[0]!.teamId)
  })

  it('rests the finalists, and fits third place in before the final', () => {
    const timing = { start: '13:00', gap: 30, pitches: 2 }
    const times = (size: number, third: boolean) =>
      timeKnockouts(knockoutPlan(GROUP_NAMES.slice(0, 4), size, third)!, timing).map((one) => `${one.stage} ${one.time}`)
    expect(times(8, false).slice(4)).toEqual(['semi 14:00', 'semi 14:00', 'final 15:00'])
    expect(times(4, true)).toEqual(['semi 13:00', 'semi 13:00', 'third 14:00', 'final 14:30'])
  })
})
