import { priceAt } from '../shared/fees'
import { isTime, sydneyDate } from '../shared/format'
import { addMinutes, GROUP_NAMES, STAGE_NAMES } from '../shared/schedule'
import { publicSettings, withDefaults } from '../shared/settings'
import type {
  Entry,
  MailLog,
  Match,
  OrganiserData,
  PublicData,
  PublicTeam,
  Registration,
  RegistrationStatus,
  Settings,
  Side,
  Stage,
} from '../shared/types'
import {
  clean,
  nameKey,
  readCaptain,
  readSheet,
  validateRegistration,
  validateSettings,
  type Errors,
} from '../shared/validation'
import { createSession, passwordMatches, sessionIsValid, sha256 } from './auth'
import { captainMail, confirmedMail, organiserMail, testMail, type Mail, type Mailer } from './mail'
import type { Store } from './store'

export interface Deps {
  store: Store
  /** Unset means nobody can sign in to the organiser area. */
  password: string | undefined
  mailer: Mailer | null
  now?: () => Date
  /** Clears the public page cache after a change. */
  purge?: () => Promise<void>
}

export interface Call {
  /** Keeps the function alive for work that should not delay the response. */
  waitUntil(work: Promise<unknown>): void
}

export const MIN_PASSWORD = 10
export const CACHE_TAG = 'tournament'
export const COOKIE = 'wfc_organiser'
const MAX_BODY = 60_000
/** Stops a script from filling the store. Far above any real tournament. */
const MAX_STORED_TEAMS = 300
const MAX_MATCHES = 300

class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: Errors,
  ) {
    super(message)
  }
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

async function readBody(request: Request): Promise<Record<string, unknown>> {
  // A JSON content type cannot be sent by a plain form on another site.
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'Send JSON.')
  const text = await request.text()
  if (text.length > MAX_BODY) throw new Refused(413, 'That is too much data.')
  try {
    const value: unknown = JSON.parse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch {
    // Falls through to the refusal below.
  }
  throw new Refused(400, 'That could not be read.')
}

const cookie = (request: Request) =>
  request.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)

const REFERENCE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function createApi({ store, password, mailer, now = () => new Date(), purge = async () => {} }: Deps) {
  const readSettings = async () => withDefaults(await store.get<Partial<Settings>>('settings'))
  const readAll = async <T>(prefix: string) =>
    (await Promise.all((await store.list(prefix)).map((key) => store.get<T>(key)))).filter((item) => item !== null)
  const readTeams = async () =>
    (await readAll<Registration>('teams/')).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const readMatches = async () => (await readAll<Match>('matches/')).sort((a, b) => a.seq - b.seq)
  const idFor = async (key: string) => (await sha256(key)).slice(0, 12)

  /* ---------- public ---------- */

  async function tournament(): Promise<Response> {
    const [settings, teams, matches] = await Promise.all([readSettings(), readTeams(), readMatches()])
    const data: PublicData = {
      settings: publicSettings(settings),
      teams: teams
        .filter((team) => team.status === 'confirmed')
        .map(publicTeam)
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })),
      held: teams.filter((team) => team.status === 'pending').length,
      matches,
    }
    return json(data, 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      'Netlify-Cache-Tag': CACHE_TAG,
    })
  }

  async function register(request: Request, call: Call): Promise<Response> {
    const body = await readBody(request)
    // People never see this field. Scripts that fill in everything do.
    if (clean(body.referral)) throw new Refused(400, 'That did not go through. Reload the page and try again.')
    const key = body.key
    if (typeof key !== 'string' || !/^[0-9a-f-]{36}$/.test(key)) throw new Refused(400, 'Reload the page and try again.')
    const id = await idFor(key)

    // The same key means the same form sent twice, for example after a lost connection.
    const already = await store.get<Registration>(`teams/${id}`)
    if (already) return json({ key: already.key }, 200)

    const [settings, teams] = await Promise.all([readSettings(), readTeams()])
    const active = teams.filter((team) => team.status !== 'withdrawn')
    if (!settings.registrationOpen) throw new Refused(409, 'Registration is closed.')
    if (active.length >= settings.maxTeams) throw new Refused(409, `All ${settings.maxTeams} places are taken.`)
    if (teams.length >= MAX_STORED_TEAMS) throw new Refused(409, 'Registration is paused. Contact the organisers.')

    const checked = validateRegistration(body, settings)
    const errors: Errors = checked.ok ? {} : checked.errors
    const wanted = nameKey(clean((body.sheet as { teamName?: unknown } | undefined)?.teamName))
    if (wanted && active.some((team) => nameKey(team.sheet.teamName) === wanted)) {
      errors.teamName = 'Another team already has this name.'
    }
    if (!checked.ok || Object.keys(errors).length) throw new Refused(422, 'Some details need fixing.', errors)

    const team = await newTeam(key, checked.value, settings, teams)
    if (!(await store.create(`teams/${id}`, team))) return json({ key }, 200)
    call.waitUntil(Promise.all([purge(), sendRegistrationMail(team, settings, new URL(request.url).origin)]))
    return json({ key }, 201)
  }

  async function newTeam(
    key: string,
    { captain, sheet }: Pick<Registration, 'captain' | 'sheet'>,
    settings: Settings,
    teams: Registration[],
  ): Promise<Registration> {
    const stamp = now().toISOString()
    return {
      id: await idFor(key),
      key,
      reference: await newReference(key, settings, teams),
      createdAt: stamp,
      updatedAt: stamp,
      status: 'pending',
      confirmedAt: null,
      amountDue: priceAt(settings, now()).amount,
      captain,
      sheet,
      group: null,
      note: '',
    }
  }

  /** Short enough for every bank's reference field, with no look-alike letters. */
  async function newReference(key: string, settings: Settings, teams: Registration[]) {
    const used = new Set(teams.map((team) => team.reference))
    const prefix = settings.shortName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'TEAM'
    for (let attempt = 0; ; attempt++) {
      const digest = await sha256(`${key}:reference:${attempt}`)
      const code = [0, 1, 2, 3]
        .map((i) => REFERENCE_LETTERS[parseInt(digest.slice(i * 8, i * 8 + 8), 16) % REFERENCE_LETTERS.length])
        .join('')
      if (!used.has(`${prefix}-${code}`)) return `${prefix}-${code}`
    }
  }

  async function sendRegistrationMail(team: Registration, settings: Settings, origin: string) {
    if (!mailer) return
    const outcome = await Promise.allSettled([
      mailer.send(organiserMail(team, settings, origin, alertAddresses(settings)), settings.name),
      mailer.send(captainMail(team, settings, origin), settings.name),
    ])
    for (const result of outcome) if (result.status === 'rejected') console.error('Email failed:', result.reason)
    const [organisers, captain] = outcome.map((result) => (result.status === 'fulfilled' ? 'sent' : 'failed'))
    const log: MailLog = { organisers: organisers!, captain: captain!, at: now().toISOString() }
    await store.set(`mail/${team.id}`, log)
  }

  const alertAddresses = (settings: Settings) =>
    settings.alertEmails ? settings.alertEmails.split(', ') : mailer ? [mailer.inbox] : []

  /* ---------- a captain's own entry ---------- */

  async function findEntry(key: string): Promise<Registration> {
    const team = /^[0-9a-f-]{36}$/.test(key) ? await store.get<Registration>(`teams/${await idFor(key)}`) : null
    if (!team || team.key !== key) throw new Refused(404, 'We could not find this entry.')
    return team
  }

  const canEdit = (team: Registration, settings: Settings) =>
    team.status !== 'withdrawn' && (!settings.date || sydneyDate(now()) < settings.date)

  function entryView(team: Registration, settings: Settings): Entry {
    return {
      reference: team.reference,
      status: team.status,
      amountDue: team.amountDue,
      captain: team.captain,
      sheet: team.sheet,
      payId: settings.payId,
      payIdName: settings.payIdName,
      canEdit: canEdit(team, settings),
      emailOn: mailer !== null,
    }
  }

  async function saveEntry(request: Request, key: string, call: Call): Promise<Response> {
    const [body, team, settings] = await Promise.all([readBody(request), findEntry(key), readSettings()])
    if (!canEdit(team, settings)) throw new Refused(409, 'Team sheets are locked. Contact the organisers to change yours.')
    const errors: Errors = {}
    const captain = readCaptain(body.captain, errors)
    const sheet = readSheet({ ...(body.sheet as object), teamName: team.sheet.teamName }, settings, errors)
    if (Object.keys(errors).length) throw new Refused(422, 'Some details need fixing.', errors)
    const saved = await store.update<Registration>(`teams/${team.id}`, (current) => ({
      ...current,
      captain,
      // The team name stays as the organisers have it.
      sheet: { ...sheet, teamName: current.sheet.teamName },
      updatedAt: now().toISOString(),
    }))
    call.waitUntil(purge())
    return json(entryView(saved ?? team, settings))
  }

  /* ---------- organisers ---------- */

  async function login(request: Request): Promise<Response> {
    const ready = requirePassword()
    const body = await readBody(request)
    if (typeof body.password !== 'string' || !(await passwordMatches(body.password, ready))) {
      throw new Refused(401, 'That password is not right.')
    }
    const session = await createSession(ready, now())
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(session.value, session.maxAge) })
  }

  const sessionCookie = (value: string, maxAge: number) =>
    `${COOKIE}=${value}; Path=/api/organiser; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`

  function requirePassword(): string {
    if (!password || password.length < MIN_PASSWORD) {
      throw new Refused(
        503,
        `The organiser area is locked until ORGANISER_PASSWORD is set in Netlify (at least ${MIN_PASSWORD} characters).`,
      )
    }
    return password
  }

  async function organiserData(): Promise<OrganiserData> {
    const mailKeys = await store.list('mail/')
    const [settings, teams, matches, logs] = await Promise.all([
      readSettings(),
      readTeams(),
      readMatches(),
      Promise.all(mailKeys.map(async (key) => [key.slice(5), await store.get<MailLog>(key)] as const)),
    ])
    const mail = Object.fromEntries(logs.filter((log): log is readonly [string, MailLog] => log[1] !== null))
    return { settings, teams, matches, mail, emailOn: mailer !== null }
  }

  /** Organisers can save a short squad, and leave out contact details. Captains cannot. */
  function readTeamForm(body: Record<string, unknown>, settings: Settings, others: Registration[], errors: Errors) {
    const change: Partial<Pick<Registration, 'amountDue' | 'captain' | 'sheet'>> = {}
    if ('amountDue' in body) {
      const amount = body.amountDue === null || body.amountDue === '' ? null : Number(body.amountDue)
      if (amount !== null && !(amount >= 0 && amount <= 100_000)) errors.amountDue = 'Use an amount in dollars, like 300.'
      else change.amountDue = amount === null ? null : Math.round(amount * 100) / 100
    }
    if ('captain' in body) change.captain = readCaptain(body.captain, errors, false)
    if ('sheet' in body) {
      change.sheet = readSheet(body.sheet, { squadMin: 0, squadMax: Math.max(settings.squadMax, 25) }, errors)
      const wanted = nameKey(change.sheet.teamName)
      if (others.some((team) => team.status !== 'withdrawn' && nameKey(team.sheet.teamName) === wanted)) {
        errors.teamName = 'Another team already has this name.'
      }
    }
    return change
  }

  /** For teams that sign up in person or by message. Their captain gets the same private link. */
  async function addTeam(request: Request): Promise<Response> {
    const [body, settings, teams] = await Promise.all([readBody(request), readSettings(), readTeams()])
    const errors: Errors = {}
    const { captain, sheet, amountDue } = readTeamForm({ captain: null, sheet: null, ...body }, settings, teams, errors)
    if (!captain || !sheet || Object.keys(errors).length) throw new Refused(422, 'Some details need fixing.', errors)
    const team = await newTeam(crypto.randomUUID(), { captain, sheet }, settings, teams)
    const saved = amountDue === undefined ? team : { ...team, amountDue }
    await store.set(`teams/${team.id}`, saved)
    return json(saved, 201)
  }

  async function changeTeam(id: string, request: Request, call: Call): Promise<Response> {
    const [body, settings, teams, before] = await Promise.all([
      readBody(request),
      readSettings(),
      readTeams(),
      store.get<Registration>(`teams/${id}`),
    ])
    if (!before) throw new Refused(404, 'That team no longer exists.')

    const errors: Errors = {}
    const others = teams.filter((team) => team.id !== id)
    const change: Partial<Registration> = readTeamForm(body, settings, others, errors)
    if ('status' in body) {
      if (!['pending', 'confirmed', 'withdrawn'].includes(body.status as string)) throw new Refused(400, 'Unknown status.')
      change.status = body.status as RegistrationStatus
      change.confirmedAt = change.status === 'confirmed' ? (before.confirmedAt ?? now().toISOString()) : null
      if (change.status === 'withdrawn') change.group = null
    }
    if ('group' in body) change.group = readGroup(body.group)
    if ('note' in body) change.note = clean(body.note).slice(0, 500)
    if (Object.keys(errors).length) throw new Refused(422, 'Some details need fixing.', errors)

    const saved = await store.update<Registration>(`teams/${id}`, (current) => ({
      ...current,
      ...change,
      updatedAt: now().toISOString(),
    }))
    if (!saved) throw new Refused(404, 'That team no longer exists.')
    if (mailer && saved.captain.email && before.status === 'pending' && saved.status === 'confirmed') {
      call.waitUntil(sendQuietly(confirmedMail(saved, settings, new URL(request.url).origin), settings))
    }
    return json(saved)
  }

  const sendQuietly = async (mail: Mail, settings: Settings) => {
    try {
      await mailer?.send(mail, settings.name)
    } catch (error) {
      console.error('Email failed:', error)
    }
  }

  const readGroup = (value: unknown): string | null => {
    if (value === null || value === '') return null
    if (typeof value === 'string' && GROUP_NAMES.includes(value)) return value
    throw new Refused(400, 'Unknown group.')
  }

  async function changeGroups(request: Request): Promise<Response> {
    const body = await readBody(request)
    const groups = Object.entries((body.groups ?? {}) as Record<string, unknown>).slice(0, MAX_STORED_TEAMS)
    const saved = await Promise.all(
      groups.map(([id, group]) => {
        const next = readGroup(group)
        return /^[0-9a-f]{12}$/.test(id)
          ? store.update<Registration>(`teams/${id}`, (team) => ({ ...team, group: next }))
          : null
      }),
    )
    return json(saved.filter(Boolean))
  }

  function readMatch(input: unknown, teamIds: Set<string>, current?: Match): Omit<Match, 'id' | 'seq'> {
    const raw = { ...current, ...(input as object) } as Record<string, unknown>
    if (typeof raw.stage !== 'string' || !Object.hasOwn(STAGE_NAMES, raw.stage)) throw new Refused(400, 'Unknown stage.')
    const side = (value: unknown): Side => {
      const { teamId, label } = (value ?? {}) as Partial<Side>
      const known = typeof teamId === 'string' && teamIds.has(teamId)
      return { teamId: known ? teamId : null, label: clean(label).slice(0, 40) }
    }
    const score = (value: unknown) => {
      if (value === null || value === undefined || value === '') return null
      const number = Number(value)
      if (!Number.isInteger(number) || number < 0 || number > 99) throw new Refused(400, 'Scores run from 0 to 99.')
      return number
    }
    const time = clean(raw.time)
    if (time && !isTime(time)) throw new Refused(400, 'Choose a kick-off time.')
    const [home, away] = [side(raw.home), side(raw.away)]
    if (home.teamId && home.teamId === away.teamId) throw new Refused(400, 'Choose two different teams.')
    const [homeScore, awayScore] = [score(raw.homeScore), score(raw.awayScore)]
    const knockout = raw.stage !== 'group'
    if (raw.final === true && (homeScore === null || awayScore === null)) {
      throw new Refused(400, 'Enter both scores before marking full time.')
    }
    return {
      stage: raw.stage as Stage,
      group: knockout ? null : readGroup(raw.group ?? null),
      home,
      away,
      time,
      pitch: clean(raw.pitch).slice(0, 20),
      homeScore,
      awayScore,
      homePens: knockout ? score(raw.homePens) : null,
      awayPens: knockout ? score(raw.awayPens) : null,
      final: raw.final === true,
    }
  }

  async function addMatches(request: Request): Promise<Response> {
    const [body, teams, existing] = await Promise.all([readBody(request), readTeams(), readMatches()])
    const teamIds = new Set(teams.map((team) => team.id))
    const replaced = existing.filter(
      (match) =>
        (body.replace === 'group' && match.stage === 'group') || (body.replace === 'knockout' && match.stage !== 'group'),
    )
    const drafts = Array.isArray(body.matches) ? body.matches : []
    if (existing.length - replaced.length + drafts.length > MAX_MATCHES) throw new Refused(400, 'That is too many matches.')
    const first = Math.max(0, ...existing.map((match) => match.seq)) + 1
    const added = drafts.map((draft, i): Match => ({
      id: crypto.randomUUID().slice(0, 13),
      seq: first + i,
      ...readMatch(draft, teamIds),
    }))
    await Promise.all([
      ...replaced.map((match) => store.remove(`matches/${match.id}`)),
      ...added.map((match) => store.set(`matches/${match.id}`, match)),
    ])
    return json(await readMatches(), 201)
  }

  /** For a day that runs late: moves every match that has not started by the same number of minutes. */
  async function shiftMatches(request: Request): Promise<Response> {
    const [body, matches] = await Promise.all([readBody(request), readMatches()])
    const minutes = Number(body.minutes)
    if (!Number.isInteger(minutes) || !minutes || Math.abs(minutes) > 240) throw new Refused(400, 'Choose how many minutes.')
    const waiting = matches.filter((match) => match.time && match.homeScore === null)
    const saved = await Promise.all(
      waiting.map((match) =>
        store.update<Match>(`matches/${match.id}`, (current) => ({ ...current, time: addMinutes(current.time, minutes) })),
      ),
    )
    return json(saved.filter(Boolean))
  }

  async function changeSettings(request: Request): Promise<Response> {
    const checked = validateSettings(await readBody(request), await readSettings())
    if (!checked.ok) throw new Refused(422, 'Some settings need fixing.', checked.errors)
    await store.set('settings', checked.value)
    // With fewer groups, the teams in the ones that are gone need a new home.
    const kept = GROUP_NAMES.slice(0, checked.value.groups)
    const stranded = (await readTeams()).filter((team) => team.group !== null && !kept.includes(team.group))
    await Promise.all(stranded.map((team) => store.update<Registration>(`teams/${team.id}`, (current) => ({ ...current, group: null }))))
    return json(checked.value)
  }

  async function changeMatch(id: string, request: Request): Promise<Response> {
    const [body, teams] = await Promise.all([readBody(request), readTeams()])
    const teamIds = new Set(teams.map((team) => team.id))
    const saved = await store.update<Match>(`matches/${id}`, (current) => ({
      id: current.id,
      seq: current.seq,
      ...readMatch(body, teamIds, current),
    }))
    if (!saved) throw new Refused(404, 'That match no longer exists.')
    return json(saved)
  }

  async function organiser(request: Request, path: string[], call: Call): Promise<Response> {
    const secret = requirePassword()
    if (!(await sessionIsValid(cookie(request), secret, now()))) throw new Refused(401, 'Sign in to continue.')
    const [area, id] = path
    const route = `${request.method} ${area ?? ''}${id ? '/:id' : ''}`
    if (route === 'GET ') return json(await organiserData())
    if (route === 'POST logout') return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) })
    if (route === 'POST test-email') {
      if (!mailer) throw new Refused(409, 'Email is not set up yet.')
      const settings = await readSettings()
      const to = alertAddresses(settings)
      try {
        await mailer.send(testMail(settings, to), settings.name)
      } catch (error) {
        throw new Refused(502, `The mail server refused it: ${error instanceof Error ? error.message : 'unknown error'}`)
      }
      return json({ to })
    }

    if (id && !/^[0-9a-f-]{12,13}$/.test(id)) throw new Refused(404, 'Not found.')
    const change = async () => {
      switch (route) {
        case 'POST teams':
          return addTeam(request)
        case 'PATCH teams/:id':
          return changeTeam(id!, request, call)
        case 'DELETE teams/:id':
          await Promise.all([store.remove(`teams/${id}`), store.remove(`mail/${id}`)])
          return json({ ok: true })
        case 'PUT groups':
          return changeGroups(request)
        case 'POST matches':
          return addMatches(request)
        case 'PUT matches':
          return shiftMatches(request)
        case 'PATCH matches/:id':
          return changeMatch(id!, request)
        case 'DELETE matches/:id':
          await store.remove(`matches/${id}`)
          return json({ ok: true })
        case 'PUT settings':
          return changeSettings(request)
        default:
          throw new Refused(404, 'Not found.')
      }
    }
    const response = await change()
    // Finished before replying, so the public pages are right when an organiser looks.
    await purge()
    return response
  }

  return async function handle(request: Request, call: Call): Promise<Response> {
    const [area, ...path] = new URL(request.url).pathname.replace(/^\/api\//, '').split('/').filter(Boolean)
    const route = `${request.method} ${area ?? ''}`
    try {
      if (route === 'GET tournament') return await tournament()
      if (route === 'POST register') return await register(request, call)
      if (route === 'GET entry') {
        const [team, settings] = await Promise.all([findEntry(path[0] ?? ''), readSettings()])
        return json(entryView(team, settings))
      }
      if (route === 'PUT entry') return await saveEntry(request, path[0] ?? '', call)
      if (route === 'POST login') return await login(request)
      if (area === 'organiser') return await organiser(request, path, call)
      return json({ error: 'Not found.' }, 404)
    } catch (error) {
      if (error instanceof Refused) return json({ error: error.message, fields: error.fields }, error.status)
      console.error(error)
      return json({ error: 'Something went wrong on our side. Try again in a moment.' }, 500)
    }
  }
}

function publicTeam(team: Registration): PublicTeam {
  const captain = nameKey(team.captain.name)
  const mark = <T extends { name: string }>(player: T) =>
    nameKey(player.name) === captain ? { ...player, captain: true as const } : player
  const { teamName, kit, formation, starters, subs } = team.sheet
  return {
    id: team.id,
    name: teamName,
    kit,
    formation,
    starters: starters.map((player) => player && mark(player)),
    subs: subs.map(mark),
    group: team.group,
  }
}
