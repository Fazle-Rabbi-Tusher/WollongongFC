import { sydneyDate } from './format'
import type { Settings } from './types'

export interface Price {
  /** What a team registering now pays, or null if no price is set. */
  amount: number | null
  early: boolean
}

/** The early price runs until midnight, Sydney time, at the end of `earlyUntil`. */
export function priceAt(settings: Pick<Settings, 'fee' | 'earlyFee' | 'earlyUntil'>, now: Date): Price {
  const early = settings.earlyFee !== null && settings.earlyUntil !== '' && sydneyDate(now) <= settings.earlyUntil
  return { amount: early ? settings.earlyFee : settings.fee, early }
}
