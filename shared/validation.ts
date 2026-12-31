import { isFormation, STARTERS } from './formations'
import { isDate, isTime } from './format'
import { bankAccount } from './payment'
import { STATS } from './stats'
import type { Captain, Kit, KitPattern, KnockoutSize, Line, Mailbox, Player, Settings, Substitute, TeamSheet } from './types'

/** Field path to message, for example { "starters.2.number": "..." }. */
export type Errors = Record<string, string>
export type Result<T> = { ok: true; value: T } | { ok: false; errors: Errors }

type Loose = Record<string, unknown>
const object = (value: unknown): Loose =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Loose) : {}
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

/** Trims, joins repeated spaces, and drops control and text-direction override characters. */
export const clean = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .normalize('NFC')
        .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : ''

/** Two names with the same key count as the same name: "FC Kings" and "fc-kings". */
export const nameKey = (name: string): string => name.toLocaleLowerCase('en').replace(/[^\p{L}\p{N}\p{M}]/gu, '')

const length = (value: string) => [...value].length
const hasLetter = (value: string) => /[\p{L}\p{N}]/u.test(value)

export const KIT_PATTERNS: KitPattern[] = ['plain', 'stripes', 'hoops', 'halves', 'sash']
const LINES: Line[] = ['GK', 'DEF', 'MID', 'FWD']
export const KNOCKOUT_SIZES: KnockoutSize[] = [8, 4, 2, 0]
const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
export const isEmail = (value: string) =>
  value.length <= 120 && /^[^\s@,;:<>"()[\]\\]+@[^\s@,;:<>"()[\]\\]+\.[a-z]{2,}$/i.test(value)

/** Returns a tidy mobile number, or null. Overseas numbers need a leading +. */
export function tidyMobile(value: unknown): string | null {
  const raw = clean(value).replace(/[\s().-]/g, '')
  if (!/^\+?\d+$/.test(raw)) return null
  const local = raw.replace(/^(?:\+?61)0?(?=4\d{8}$)/, '0')
  if (/^04\d{8}$/.test(local)) return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
  if (/^\+(?!61)[1-9]\d{7,14}$/.test(raw)) return raw
  return null
}

function readName(value: unknown, path: string, errors: Errors, max: number, missing: string): string {
  const name = clean(value)
  if (!name) errors[path] = missing
  else if (!hasLetter(name)) errors[path] = 'Use letters or numbers.'
  else if (length(name) > max) errors[path] = `Keep this under ${max + 1} characters.`
  return name
}

function readNumber(value: unknown, path: string, errors: Errors): number | null {
  const raw = typeof value === 'number' ? String(value) : clean(value)
  if (raw === '') return null
  if (!/^\d{1,2}$/.test(raw) || Number(raw) < 1) {
    errors[path] = 'Use 1 to 99.'
    return null
  }
  return Number(raw)
}

/** Organisers can leave out contact details they do not have yet. Captains cannot. */
export function readCaptain(input: unknown, errors: Errors, contactNeeded = true): Captain {
  const raw = object(input)
  const name = readName(raw.name, 'captain.name', errors, 60, 'Enter the captain’s name.')
  const email = clean(raw.email)
  if (email ? !isEmail(email) : contactNeeded) {
    errors['captain.email'] = email ? 'Check this email address, for example sam@example.com.' : 'Enter an email address.'
  }
  const mobile = tidyMobile(raw.mobile)
  if (!clean(raw.mobile)) {
    if (contactNeeded) errors['captain.mobile'] = 'Enter a mobile number.'
  } else if (!mobile) errors['captain.mobile'] = 'Enter a mobile like 0412 345 678, or start with + for an overseas number.'
  return { name, email, mobile: mobile ?? '' }
}

function readKit(input: unknown): Kit {
  const raw = object(input)
  return {
    base: isColour(raw.base) ? raw.base.toLowerCase() : '#f4f5f1',
    trim: isColour(raw.trim) ? raw.trim.toLowerCase() : '#17181a',
    pattern: KIT_PATTERNS.includes(raw.pattern as KitPattern) ? (raw.pattern as KitPattern) : 'plain',
  }
}

export function readSheet(
  input: unknown,
  limits: Pick<Settings, 'squadMin' | 'squadMax'>,
  errors: Errors,
): TeamSheet {
  const raw = object(input)
  const teamName = readName(raw.teamName, 'teamName', errors, 32, 'Enter a team name.')
  const formation = isFormation(raw.formation) ? raw.formation : '2-3-1'

  const wearing = new Map<number, string>()
  const readPlayer = (value: unknown, path: string): Player | null => {
    const row = object(value)
    const blank = !clean(row.name)
    const number = readNumber(row.number, `${path}.number`, errors)
    if (blank) {
      if (number !== null) errors[`${path}.name`] = `Add a name for number ${number}.`
      return null
    }
    const name = readName(row.name, `${path}.name`, errors, 40, '')
    if (number !== null) {
      const other = wearing.get(number)
      if (other !== undefined) errors[`${path}.number`] = `${other} already has ${number}.`
      else wearing.set(number, name)
    }
    return { id: '', name, number }
  }

  const givenStarters = array(raw.starters)
  const starters = Array.from({ length: STARTERS }, (_, i) => readPlayer(givenStarters[i], `starters.${i}`))
  const subs: Substitute[] = []
  array(raw.subs)
    .slice(0, 40)
    .forEach((value, i) => {
      const player = readPlayer(value, `subs.${i}`)
      const line = object(value).line as Line
      if (player) subs.push({ ...player, line: LINES.includes(line) ? line : 'MID' })
    })

  const named = starters.filter(Boolean).length + subs.length
  if (named < limits.squadMin) {
    if (limits.squadMin >= STARTERS) {
      starters.forEach((player, i) => {
        if (!player) errors[`starters.${i}.name`] ??= 'Add a name.'
      })
    }
    errors.squad = `Name at least ${limits.squadMin} ${limits.squadMin === 1 ? 'player' : 'players'}. You have ${named}.`
  } else if (named > limits.squadMax) {
    errors.squad = `A squad can have up to ${limits.squadMax} players. You have ${named}.`
  }

  return { teamName, kit: readKit(raw.kit), formation, starters, subs }
}

export function validateRegistration(
  input: unknown,
  limits: Pick<Settings, 'squadMin' | 'squadMax'>,
): Result<{ captain: Captain; sheet: TeamSheet }> {
  const raw = object(input)
  const errors: Errors = {}
  const captain = readCaptain(raw.captain, errors)
  const sheet = readSheet(raw.sheet, limits, errors)
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { captain, sheet } }
}

/** A captain's own sign-up. They have to agree to the terms and the game rules, if there are any. */
export function validateSignUp(
  input: unknown,
  settings: Pick<Settings, 'squadMin' | 'squadMax' | 'terms' | 'rules'>,
): ReturnType<typeof validateRegistration> {
  const checked = validateRegistration(input, settings)
  if (object(input).agreed === true || !(settings.terms || settings.rules)) return checked
  return { ok: false, errors: { ...(checked.ok ? {} : checked.errors), agreed: 'Tick this box to register your team.' } }
}

export function validateSettings(input: unknown, current: Settings): Result<Settings> {
  const raw = object(input)
  const errors: Errors = {}
  const next: Settings = { ...current }

  const text = (key: keyof Settings, max: number, required = '') => {
    if (!(key in raw)) return
    const value = clean(raw[key])
    if (required && !value) errors[key] = required
    else if (length(value) > max) errors[key] = `Keep this under ${max + 1} characters.`
    ;(next[key] as string) = value
  }
  /** Keeps line breaks, unlike the single-line fields. */
  const paragraphs = (key: keyof Settings, max: number) => {
    if (!(key in raw)) return
    const given = raw[key]
    const value = typeof given === 'string' ? given.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, '').trim() : ''
    if (length(value) > max) errors[key] = `Keep this under ${max.toLocaleString('en-AU')} characters.`
    ;(next[key] as string) = value
  }
  /** Banks print these in groups, and people paste the gaps. */
  const digits = (key: keyof Settings, wanted: RegExp, problem: string) => {
    if (!(key in raw)) return
    const value = clean(raw[key]).replace(/[\s\p{Pd}]/gu, '')
    if (value && !wanted.test(value)) errors[key] = problem
    ;(next[key] as string) = value
  }
  const whole = (key: keyof Settings, min: number, max: number) => {
    if (!(key in raw)) return
    const value = Number(raw[key])
    if (raw[key] === '' || !Number.isInteger(value) || value < min || value > max) {
      errors[key] = `Use a whole number from ${min} to ${max}.`
    } else (next[key] as number) = value
  }
  const amount = (key: keyof Settings) => {
    if (!(key in raw)) return
    if (raw[key] === '' || raw[key] === null) {
      ;(next[key] as number | null) = null
      return
    }
    const value = Number(raw[key])
    if (!Number.isFinite(value) || value < 0 || value > 100_000) errors[key] = 'Use an amount in dollars, like 300.'
    else (next[key] as number) = Math.round(value * 100) / 100
  }
  const date = (key: keyof Settings) => {
    if (!(key in raw)) return
    const value = clean(raw[key])
    if (value && !isDate(value)) errors[key] = 'Choose a date.'
    else (next[key] as string) = value
  }
  const time = (key: keyof Settings) => {
    if (!(key in raw)) return
    const value = clean(raw[key])
    if (value && !isTime(value)) errors[key] = 'Choose a time.'
    else (next[key] as string) = value
  }

  text('name', 40, 'Enter the tournament name.')
  text('shortName', 6, 'Enter a short name.')
  date('date')
  time('startTime')
  time('endTime')
  text('venue', 80)
  whole('maxTeams', 2, 64)
  whole('squadMin', 1, 20)
  whole('squadMax', 7, 25)
  amount('earlyFee')
  date('earlyUntil')
  amount('fee')
  amount('prizeWinner')
  amount('prizeRunnerUp')
  text('prizeNote', 140)
  whole('groups', 1, 8)
  text('contactInstagram', 300)
  text('payId', 120)
  if ('payId' in raw && bankAccount(next.payId)) errors.payId = 'This is a bank account. Use the BSB and account number boxes for it.'
  text('payIdName', 80)
  digits('bsb', /^\d{6}$/, 'A BSB is 6 digits, like 123-456.')
  digits('accountNumber', /^\d{4,10}$/, 'Use only the account number, 4 to 10 digits.')
  next.bsb = next.bsb.replace(/^(\d{3})(\d{3})$/, '$1-$2')
  if (next.bsb && !next.accountNumber) errors.accountNumber ??= 'Add the account number that goes with the BSB.'
  if (next.accountNumber && !next.bsb) errors.bsb ??= 'Add the BSB that goes with the account number.'
  if ('knockout' in raw) {
    const size = Number(raw.knockout)
    if (KNOCKOUT_SIZES.includes(size as KnockoutSize)) next.knockout = size as KnockoutSize
    else errors.knockout = 'Choose how the knockouts start.'
  }
  // Every group winner needs a place in the knockouts.
  if (next.knockout && next.knockout < next.groups) next.knockout = next.groups > 4 ? 8 : 4
  if ('stats' in raw) next.stats = STATS.filter((stat) => array(raw.stats).includes(stat))
  if ('registrationOpen' in raw) next.registrationOpen = raw.registrationOpen === true
  paragraphs('info', 4000)
  paragraphs('rules', 20_000)
  paragraphs('terms', 20_000)
  if ('contactEmail' in raw) {
    const email = clean(raw.contactEmail)
    if (email && !isEmail(email)) errors.contactEmail = 'Check this email address.'
    next.contactEmail = email
  }
  if ('alertEmails' in raw) {
    const emails = clean(raw.alertEmails).split(/[\s,;]+/).filter(Boolean)
    const wrong = emails.find((email) => !isEmail(email))
    if (wrong) errors.alertEmails = `Check "${wrong}". Separate addresses with commas.`
    else if (emails.length > 6) errors.alertEmails = 'Use up to 6 addresses.'
    next.alertEmails = emails.join(', ')
  }
  next.contactInstagram = next.contactInstagram.replace(/^@|^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '')
  if (next.contactInstagram && !/^[\w.]{1,30}$/.test(next.contactInstagram)) {
    errors.contactInstagram = 'Use just the handle, like wollongongcup.'
  }
  if (next.squadMin > next.squadMax) errors.squadMin ??= 'This is higher than the squad limit.'
  if (next.earlyFee !== null && !next.earlyUntil) errors.earlyUntil ??= 'Choose the last day of the early price.'

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: next }
}

/** Checked on the organiser's own phone first, so a real Gmail password typed by mistake is never sent. */
export function validateMailbox(input: unknown): Result<Mailbox> {
  const raw = object(input)
  const errors: Errors = {}
  const address = clean(raw.address)
  if (!isEmail(address)) errors.address = address ? 'Check this address, for example cup@gmail.com.' : 'Enter the Gmail address.'
  // Google shows the 16 letters in groups of four, and people paste the gaps.
  const password = clean(raw.password).replace(/\s/g, '')
  if (!/^[a-z]{16}$/i.test(password)) {
    errors.password = password ? 'An app password is 16 letters. Your normal Gmail password does not work here.' : 'Enter the app password.'
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { address, password } }
}
