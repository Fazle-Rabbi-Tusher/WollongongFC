import { describe, expect, it } from 'vitest'
import { HOUSE_KIT } from '../src/art/kits'
import { emptyReport, leaders, playerTallies, scorerText, STAT_NAMES, STATS } from '../shared/stats'
import type { Goal, Match, PlayerRef, PublicPlayer, PublicTeam, Report, StatId } from '../shared/types'

const player = (id: string, name: string): PublicPlayer => ({ id, name, number: null })
const team = (id: string, group: string, names: string[]): PublicTeam => ({
  id,
  name: id.toUpperCase(),
  kit: HOUSE_KIT,
  group,
  formation: '2-3-1',
  starters: names.map((name, i) => player(`${id}${i}`, name)),
  subs: [],
})
const reds = team('reds', 'A', ['Kay Moss', 'Ana Ruiz', 'Ben Cole'])
const blues = team('blues', 'A', ['Gil Hart', 'Cy Rao', 'Di Fox'])
const teams = [reds, blues]

const who = (id: string, name = 'As it was'): PlayerRef => ({ id, name, teamId: id.slice(0, -1) })
const goal = (id: string, assist?: string): Goal => ({ by: who(id), assist: assist ? who(assist) : null })
const OWN: Goal = { by: 'own', assist: null }

let seq = 0
const match = (score: [number, number] | null, report?: Partial<Report>, more: Partial<Match> = {}): Match => ({
  id: `m${++seq}`,
  seq,
  stage: 'group',
  group: 'A',
  home: { teamId: 'reds', label: '' },
  away: { teamId: 'blues', label: '' },
  time: '',
  pitch: '',
  homeScore: score?.[0] ?? null,
  awayScore: score?.[1] ?? null,
  homePens: null,
  awayPens: null,
  final: score !== null,
  ...(report && { report: { ...emptyReport(), ...report } }),
  ...more,
})
const side = (goals: Goal[], yellow: string[] = [], red: string[] = []) => ({
  goals,
  yellow: yellow.map((id) => who(id)),
  red: red.map((id) => who(id)),
})
const list = (stat: StatId, matches: Match[], from = teams) =>
  leaders(stat, from, matches).map(({ place, name, count }) => [place, name, count])

describe('the stats', () => {
  it('have a name each', () => {
    expect(STATS.map((stat) => STAT_NAMES[stat])).toEqual(['Top scorers', 'Assists', 'Player of the match', 'Clean sheets', 'Team goals', 'Cards'])
  })

  it('rank scorers, with level players sharing a place', () => {
    const matches = [
      match([3, 1], { home: side([goal('reds1'), goal('reds1', 'reds2'), goal('reds2')]), away: side([goal('blues1')]) }),
      // Goals count while the match is still going.
      match([1, 0], { home: side([goal('reds1', 'reds2')]) }, { final: false }),
    ]
    expect(list('goals', matches)).toEqual([[1, 'Ana Ruiz', 3], [2, 'Ben Cole', 1], [2, 'Cy Rao', 1]])
    expect(list('assists', matches)).toEqual([[1, 'Ben Cole', 2]])
    expect(list('goals', [])).toEqual([])
  })

  it('leave out own goals, and goals nobody has put a name to', () => {
    const matches = [match([3, 0], { home: side([OWN, { by: null, assist: null }, goal('reds2')]) })]
    expect(list('goals', matches)).toEqual([[1, 'Ben Cole', 1]])
    expect(list('teamGoals', matches)).toEqual([[1, 'REDS', 3]])
  })

  it('use the name on the team sheet, or the old one for somebody who has left', () => {
    const matches = [match([2, 0], { home: side([goal('reds1'), { by: who('reds9', 'Moved Away'), assist: null }]) })]
    expect(list('goals', matches)).toEqual([[1, 'Ana Ruiz', 1], [1, 'Moved Away', 1]])
    expect(leaders('goals', teams, matches).map((row) => row.player?.id)).toEqual(['reds1', undefined])
  })

  it('leave out teams that are not on the public site', () => {
    const matches = [match([1, 1], { home: side([goal('reds1')]), away: side([goal('blues1')], ['blues2']), best: who('blues1') })]
    for (const stat of STATS) expect(leaders(stat, [reds], matches).every((row) => row.team === reds)).toBe(true)
    expect(list('cards', matches, [reds])).toEqual([])
  })

  it('give the player of the match only at full time', () => {
    const best = { best: who('blues2') }
    expect(list('best', [match([0, 0], best, { final: false })])).toEqual([])
    expect(list('best', [match([0, 0], best), match([1, 0], best)])).toEqual([[1, 'Di Fox', 2]])
  })

  it('put a red card above two yellows', () => {
    const matches = [match([0, 0], { home: side([], ['reds1', 'reds1']), away: side([], [], ['blues1']) })]
    const rows = leaders('cards', teams, matches).map(({ name, yellow, red }) => [name, yellow, red])
    expect(rows).toEqual([['Cy Rao', 0, 1], ['Ana Ruiz', 2, 0]])
  })

  it('give a clean sheet to the goalkeeper once the match is over', () => {
    expect(list('cleanSheets', [match([0, 0], undefined, { final: false }), match(null)])).toEqual([])
    expect(list('cleanSheets', [match([2, 0]), match([0, 0]), match([1, 1])])).toEqual([[1, 'Kay Moss', 2], [2, 'Gil Hart', 1]])
  })

  it('count the knockouts too, for whoever took each place', () => {
    const final = match([1, 0], undefined, { stage: 'final', group: null, home: { teamId: null, label: '2nd Group A' }, away: { teamId: null, label: '1st Group A' } })
    const matches = [match([4, 0]), final]
    expect(list('teamGoals', matches)).toEqual([[1, 'REDS', 4], [2, 'BLUES', 1]])
    expect(list('cleanSheets', matches)).toEqual([[1, 'Gil Hart', 1], [1, 'Kay Moss', 1]])
  })

  it('add up everything one player did', () => {
    const matches = [match([1, 0], { home: side([goal('reds1', 'reds2')], ['reds2'], ['reds2']), best: who('reds2') })]
    expect(playerTallies(matches).get('reds2')).toMatchObject({ goals: 0, assists: 1, best: 1, yellow: 1, red: 1 })
  })
})

describe('the line of scorers under a match', () => {
  const names = new Map([['a1', 'Sam Lee'], ['a2', 'Sam Lee']])
  const by = (id: string, name = 'Old Name'): Goal => ({ by: { id, name, teamId: 'a' }, assist: null })

  it('counts each scorer once, and ends with own goals', () => {
    expect(scorerText([OWN, by('a1'), by('a3', 'Jo Park'), by('a1')], names)).toBe('Sam Lee (2), Jo Park, own goal')
    expect(scorerText([OWN], names)).toBe('Own goal')
    expect(scorerText([OWN, OWN], names)).toBe('2 own goals')
    expect(scorerText([{ by: null, assist: null }], names)).toBe('')
  })

  it('keeps apart two players with the same name', () => {
    expect(scorerText([by('a1'), by('a2')], names)).toBe('Sam Lee, Sam Lee')
  })
})
