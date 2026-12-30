import { FORMATIONS, reshape, STARTERS } from '../../shared/formations'
import type { FormationId, Kit, Line, TeamSheet } from '../../shared/types'

/** A row on the form. Everything stays as typed until it is checked. */
export interface Row {
  name: string
  number: string
}
export type SubRow = Row & { line: Line }

export interface SheetDraft {
  teamName: string
  kit: Kit
  formation: FormationId
  starters: Row[]
  subs: SubRow[]
}

export interface Place {
  list: 'starters' | 'subs'
  index: number
}

const COVER: Line[] = ['DEF', 'MID', 'FWD']
const blank = (): Row => ({ name: '', number: '' })
const blankSub = (index: number): SubRow => ({ ...blank(), line: COVER[index % COVER.length]! })

export function emptyDraft(formation: FormationId, subs: number): SheetDraft {
  return {
    teamName: '',
    kit: { base: '#2553d6', trim: '#f4f5f1', pattern: 'plain' },
    formation,
    starters: Array.from({ length: STARTERS }, blank),
    subs: Array.from({ length: subs }, (_, i) => blankSub(i)),
  }
}

/** Opens a saved team sheet for editing, with a blank row for every free place. */
export function toDraft(sheet: TeamSheet, subs: number): SheetDraft {
  const row = (player: { name: string; number: number | null } | null | undefined): Row =>
    player ? { name: player.name, number: player.number === null ? '' : String(player.number) } : blank()
  return {
    teamName: sheet.teamName,
    kit: sheet.kit,
    formation: sheet.formation,
    starters: Array.from({ length: STARTERS }, (_, i) => row(sheet.starters[i])),
    subs: Array.from({ length: Math.max(subs, sheet.subs.length) }, (_, i) => {
      const sub = sheet.subs[i]
      return sub ? { ...row(sub), line: sub.line } : blankSub(i)
    }),
  }
}

export const changeFormation = (draft: SheetDraft, formation: FormationId): SheetDraft => ({
  ...draft,
  formation,
  starters: reshape(draft.starters, draft.formation, formation),
})

export const rowAt = (draft: SheetDraft, { list, index }: Place): Row => draft[list][index] ?? blank()

export function changeRow(draft: SheetDraft, { list, index }: Place, change: Partial<SubRow>): SheetDraft {
  if (list === 'starters') {
    return { ...draft, starters: draft.starters.map((row, i) => (i === index ? { ...row, ...change } : row)) }
  }
  return { ...draft, subs: draft.subs.map((row, i) => (i === index ? { ...row, ...change } : row)) }
}

/** Trades two players' places. A starter moving to the bench keeps covering their line. */
export function swapPlaces(draft: SheetDraft, a: Place, b: Place): SheetDraft {
  const lineOf = ({ list, index }: Place): Line =>
    list === 'subs' ? draft.subs[index]!.line : FORMATIONS[draft.formation].spots[index]!.line
  const move = (next: SheetDraft, from: Place, to: Place) => {
    const { name, number } = rowAt(draft, from)
    return changeRow(next, to, to.list === 'subs' && name ? { name, number, line: lineOf(from) } : { name, number })
  }
  return move(move(draft, a, b), b, a)
}

export const samePlace = (a: Place | null, b: Place) => a !== null && a.list === b.list && a.index === b.index
