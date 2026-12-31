import { bankAccount } from './payment'
import { DEFAULT_RULES } from './rules'
import { STATS } from './stats'
import { DEFAULT_TERMS } from './terms'
import type { PrivateSetting, PublicSettings, Settings } from './types'

/** Starting values. Organisers change these from the organiser area. */
export const DEFAULT_SETTINGS: Settings = {
  name: 'Wollongong Football Cup',
  shortName: 'WFC',
  date: '2027-01-23',
  startTime: '10:00',
  endTime: '18:00',
  venue: 'Hockey Field, UOW',
  maxTeams: 12,
  squadMin: 7,
  squadMax: 10,
  earlyFee: 300,
  earlyUntil: '2026-12-31',
  fee: 400,
  prizeWinner: 1000,
  prizeRunnerUp: 400,
  prizeNote: 'Conditions apply. Ask the organisers for details.',
  registrationOpen: true,
  groups: 4,
  knockout: 8,
  stats: STATS,
  info: 'Food stalls and refreshments run all day. Come hungry, and bring your friends and family to watch.',
  contactEmail: '',
  contactInstagram: '',
  rules: DEFAULT_RULES,
  terms: DEFAULT_TERMS,
  payId: '',
  bsb: '',
  accountNumber: '',
  payIdName: '',
  alertEmails: '',
}

/** Typed so that the site does not compile if a private setting is missing from the list. */
const PRIVATE: Record<PrivateSetting, true> = { payId: true, bsb: true, accountNumber: true, payIdName: true, alertEmails: true }

export const publicSettings = (settings: Settings) =>
  Object.fromEntries(Object.entries(settings).filter(([key]) => !Object.hasOwn(PRIVATE, key))) as unknown as PublicSettings

/** Fills in anything missing, so older saved settings keep working. */
export function withDefaults(saved: Partial<Settings> | null): Settings {
  const settings = { ...DEFAULT_SETTINGS, ...saved }
  // The PayID box was once the only place to type a bank account.
  const bank = settings.bsb ? null : bankAccount(settings.payId)
  return bank ? { ...settings, ...bank, payId: '' } : settings
}
