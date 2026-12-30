import type { PublicSettings, Settings } from './types'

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
  info: 'Food stalls and refreshments run all day. Come hungry, and bring your friends and family to watch.',
  contactEmail: '',
  contactInstagram: '',
  payId: '',
  payIdName: '',
  alertEmails: '',
}

export function publicSettings(settings: Settings): PublicSettings {
  const { payId: _payId, payIdName: _payIdName, alertEmails: _alertEmails, ...rest } = settings
  return rest
}

/** Fills in anything missing, so older saved settings keep working. */
export const withDefaults = (saved: Partial<Settings> | null): Settings => ({ ...DEFAULT_SETTINGS, ...saved })
