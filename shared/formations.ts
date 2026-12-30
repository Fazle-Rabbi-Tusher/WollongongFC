import type { FormationId, Line, Player, TeamSheet } from './types'

export interface Spot {
  code: string
  name: string
  line: Line
  /** 0 is the left touchline, 100 the right, looking towards the goal being attacked. */
  x: number
  /** 0 is your own goal line, 100 the goal being attacked. */
  y: number
}

export interface Formation {
  id: FormationId
  summary: string
  spots: Spot[]
}

const spot = (code: string, name: string, line: Line, x: number, y: number): Spot => ({ code, name, line, x, y })
const keeper = spot('GK', 'Goalkeeper', 'GK', 50, 8)

export const FORMATIONS: Record<FormationId, Formation> = {
  '2-3-1': {
    id: '2-3-1',
    summary: 'Two at the back, three across the middle, one up front.',
    spots: [
      keeper,
      spot('LB', 'Left back', 'DEF', 29, 30),
      spot('RB', 'Right back', 'DEF', 71, 30),
      spot('LM', 'Left midfield', 'MID', 17, 57),
      spot('CM', 'Centre midfield', 'MID', 50, 53),
      spot('RM', 'Right midfield', 'MID', 83, 57),
      spot('ST', 'Striker', 'FWD', 50, 82),
    ],
  },
  '3-2-1': {
    id: '3-2-1',
    summary: 'Three defenders, two in midfield, a lone striker.',
    spots: [
      keeper,
      spot('LB', 'Left back', 'DEF', 19, 32),
      spot('CB', 'Centre back', 'DEF', 50, 28),
      spot('RB', 'Right back', 'DEF', 81, 32),
      spot('LM', 'Left midfield', 'MID', 31, 57),
      spot('RM', 'Right midfield', 'MID', 69, 57),
      spot('ST', 'Striker', 'FWD', 50, 82),
    ],
  },
  '2-2-2': {
    id: '2-2-2',
    summary: 'Pairs in every line, with two strikers.',
    spots: [
      keeper,
      spot('LB', 'Left back', 'DEF', 29, 30),
      spot('RB', 'Right back', 'DEF', 71, 30),
      spot('LM', 'Left midfield', 'MID', 25, 56),
      spot('RM', 'Right midfield', 'MID', 75, 56),
      spot('LF', 'Left striker', 'FWD', 32, 82),
      spot('RF', 'Right striker', 'FWD', 68, 82),
    ],
  },
  '3-1-2': {
    id: '3-1-2',
    summary: 'Three defenders, one in midfield, two strikers.',
    spots: [
      keeper,
      spot('LB', 'Left back', 'DEF', 19, 32),
      spot('CB', 'Centre back', 'DEF', 50, 28),
      spot('RB', 'Right back', 'DEF', 81, 32),
      spot('CM', 'Centre midfield', 'MID', 50, 55),
      spot('LF', 'Left striker', 'FWD', 31, 81),
      spot('RF', 'Right striker', 'FWD', 69, 81),
    ],
  },
  '2-1-2-1': {
    id: '2-1-2-1',
    summary: 'A diamond: one holding, two wide, one striker.',
    spots: [
      keeper,
      spot('LB', 'Left back', 'DEF', 27, 28),
      spot('RB', 'Right back', 'DEF', 73, 28),
      spot('DM', 'Defensive midfield', 'MID', 50, 42),
      spot('LM', 'Left midfield', 'MID', 21, 61),
      spot('RM', 'Right midfield', 'MID', 79, 61),
      spot('ST', 'Striker', 'FWD', 50, 83),
    ],
  },
}

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[]
export const STARTERS = 7

export const LINE_NAMES: Record<Line, string> = {
  GK: 'Goalkeeper',
  DEF: 'Defender',
  MID: 'Midfielder',
  FWD: 'Forward',
}

/** Everyone on a team sheet, starters first. */
export const squadOf = ({ starters, subs }: Pick<TeamSheet, 'starters' | 'subs'>): Player[] => [
  ...starters.filter((player) => player !== null),
  ...subs,
]

export const isFormation = (value: unknown): value is FormationId =>
  typeof value === 'string' && Object.hasOwn(FORMATIONS, value)

/**
 * Moves players to a new formation so that everyone travels as little as
 * possible. The goalkeeper stays put; the other six are matched by trying
 * every order, which is only 720 combinations.
 */
export function reshape<T>(players: T[], from: FormationId, to: FormationId): T[] {
  if (from === to) return players
  const a = FORMATIONS[from].spots
  const b = FORMATIONS[to].spots
  const cost = a.map((p) => b.map((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2))
  let best: number[] = []
  let bestCost = Infinity
  const walk = (index: number, taken: number[], total: number) => {
    if (total >= bestCost) return
    if (index === a.length) {
      best = taken
      bestCost = total
      return
    }
    for (let j = 1; j < b.length; j++) {
      if (!taken.includes(j)) walk(index + 1, [...taken, j], total + cost[index]![j]!)
    }
  }
  walk(1, [0], 0)
  const out = players.slice()
  best.forEach((target, source) => {
    out[target] = players[source]!
  })
  return out
}
