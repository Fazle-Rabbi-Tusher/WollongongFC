import type { Stage } from './types'

export const GROUP_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

export const STAGE_NAMES: Record<Stage, string> = {
  group: 'Group stage',
  quarter: 'Quarter-final',
  semi: 'Semi-final',
  third: 'Third place',
  final: 'Final',
}

export interface DraftSide {
  teamId: string | null
  label: string
}

export interface DraftMatch {
  stage: Stage
  group: string | null
  home: DraftSide
  away: DraftSide
  time: string
  pitch: string
}

export interface Timing {
  /** "HH:MM" of the first kick-off. */
  start: string
  /** Minutes from one kick-off to the next on the same pitch. */
  gap: number
  pitches: number
}

export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number) as [number, number]
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Deals teams into groups in a random order, as evenly as possible. */
export function drawGroups(ids: string[], count: number, random: () => number = Math.random): Record<string, string> {
  const pot = [...ids]
  for (let i = pot.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pot[i], pot[j]] = [pot[j]!, pot[i]!]
  }
  return Object.fromEntries(pot.map((id, i) => [id, GROUP_NAMES[i % count]!]))
}

/** Every team meets every other once. Each round uses a team at most once. */
export function roundRobin(ids: string[]): [string, string][][] {
  const ring: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids]
  const rounds: [string, string][][] = []
  for (let round = 0; round < ring.length - 1; round++) {
    const pairs: [string, string][] = []
    for (let i = 0; i < ring.length / 2; i++) {
      const [a, b] = [ring[i]!, ring[ring.length - 1 - i]!]
      if (a && b) pairs.push(round % 2 ? [b, a] : [a, b])
    }
    rounds.push(pairs)
    ring.splice(1, 0, ring.pop()!)
  }
  return rounds
}

/**
 * Fills kick-off times and pitches for all group matches. Nobody plays twice
 * at once, and back-to-back matches are avoided where there is another choice.
 */
export function scheduleGroups(groups: Record<string, string[]>, timing: Timing): DraftMatch[] {
  const waiting = Object.keys(groups)
    .sort()
    .flatMap((group) =>
      roundRobin(groups[group]!).flatMap((pairs, round) => pairs.map(([home, away]) => ({ group, round, home, away }))),
    )
  const out: DraftMatch[] = []
  let justPlayed = new Set<string>()
  for (let slot = 0; waiting.length; slot++) {
    const playing = new Set<string>()
    for (let pitch = 1; pitch <= timing.pitches; pitch++) {
      let pick = -1
      let pickCost = Infinity
      waiting.forEach((match, i) => {
        if (playing.has(match.home) || playing.has(match.away)) return
        const tired = Number(justPlayed.has(match.home)) + Number(justPlayed.has(match.away))
        const cost = tired * 100 + match.round
        if (cost < pickCost) [pick, pickCost] = [i, cost]
      })
      if (pick < 0) break
      const [match] = waiting.splice(pick, 1)
      playing.add(match!.home).add(match!.away)
      out.push({
        stage: 'group',
        group: match!.group,
        home: { teamId: match!.home, label: '' },
        away: { teamId: match!.away, label: '' },
        time: addMinutes(timing.start, slot * timing.gap),
        pitch: timing.pitches > 1 ? `Pitch ${pitch}` : '',
      })
    }
    justPlayed = playing
  }
  return out
}

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']

/**
 * Who meets whom in the first knockout round, for each number of groups and of
 * teams going through. "A1" is the winner of Group A. "BC3" is one of the best
 * third-placed teams, from Group B or C, so that nobody meets their own group
 * again straight away. "AB1" is the winner of Group A, or of Group B if that
 * would be a repeat.
 */
const FIRST_ROUND: Record<string, string> = {
  '1 to 2': 'A1 A2',
  '1 to 4': 'A1 A4, A2 A3',
  '1 to 8': 'A1 A8, A4 A5, A2 A7, A3 A6',
  '2 to 2': 'A1 B1',
  '2 to 4': 'A1 B2, B1 A2',
  '2 to 8': 'A1 B4, B2 A3, B1 A4, A2 B3',
  '3 to 4': 'AB1 ABC2, BA1 C1',
  '3 to 8': 'A1 BC3, B1 C2, C1 AB3, A2 B2',
  '4 to 4': 'A1 B1, C1 D1',
  '4 to 8': 'A1 B2, C1 D2, B1 A2, D1 C2',
  '5 to 8': 'A1 BCDE2, D1 E1, B1 ACDE2, C1 ABDE2',
  '6 to 8': 'A1 BCDEF2, C1 D1, B1 ACDEF2, E1 F1',
  '7 to 8': 'AB1 ABCDEFG2, C1 D1, BA1 E1, F1 G1',
  '8 to 8': 'A1 B1, C1 D1, E1 F1, G1 H1',
}

type Tie = Pick<DraftMatch, 'stage' | 'home' | 'away'>

/** The whole bracket, or null if there are more groups than places. */
export function knockoutPlan(groups: string[], size: number, thirdPlace = false): Tie[] | null {
  const first = FIRST_ROUND[`${groups.length} to ${size}`]
  if (!first) return null
  const place = (code: string) => {
    const rank = ORDINALS[Number(code.slice(-1)) - 1]!
    if (groups.length === 1) return `${rank} place`
    return `${rank} Group ${[...code.slice(0, -1)].map((letter) => groups[GROUP_NAMES.indexOf(letter)]).join('/')}`
  }
  const tie = (stage: Stage, home: string, away: string): Tie => ({
    stage,
    home: { teamId: null, label: home },
    away: { teamId: null, label: away },
  })
  const opening = ({ 2: 'final', 4: 'semi', 8: 'quarter' } as const)[size as 2 | 4 | 8]
  const plan = first.split(', ').map((pair) => {
    const [home, away] = pair.split(' ') as [string, string]
    return tie(opening, place(home), place(away))
  })
  if (size >= 8) {
    plan.push(tie('semi', 'Winner Quarter-final 1', 'Winner Quarter-final 2'))
    plan.push(tie('semi', 'Winner Quarter-final 3', 'Winner Quarter-final 4'))
  }
  if (size >= 4) {
    if (thirdPlace) plan.push(tie('third', 'Loser Semi-final 1', 'Loser Semi-final 2'))
    plan.push(tie('final', 'Winner Semi-final 1', 'Winner Semi-final 2'))
  }
  return plan
}

/**
 * Gives each knockout round its own kick-off times. The semi-finals are
 * followed by an empty slot, so nobody plays a final straight after one.
 */
export function timeKnockouts(plan: Tie[], { start, gap, pitches }: Timing): DraftMatch[] {
  const out: DraftMatch[] = []
  let slot = 0
  for (const stage of ['quarter', 'semi', 'third', 'final'] as const) {
    const round = plan.filter((match) => match.stage === stage)
    round.forEach((match, i) =>
      out.push({
        ...match,
        group: null,
        time: addMinutes(start, (slot + Math.floor(i / pitches)) * gap),
        pitch: pitches > 1 ? `Pitch ${(i % pitches) + 1}` : '',
      }),
    )
    slot += Math.ceil(round.length / pitches)
    if (stage === 'semi' && round.length) slot++
  }
  return out
}
