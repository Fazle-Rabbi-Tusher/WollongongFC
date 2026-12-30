import { beforeEach, describe, expect, it } from 'vitest'
import { createApi } from '../server/api'
import type { Mail, Mailer } from '../server/mail'
import { memoryStore, type Store } from '../server/store'
import type { Entry, Match, OrganiserData, PublicData, Registration } from '../shared/types'
import { entry } from './fixtures'

const PASSWORD = 'correct horse battery'
const EARLY = new Date('2026-12-30T02:00:00Z')

let store: Store
let sent: Mail[]
let clock: Date
let mailer: Mailer | null
let mailFails: boolean
let password: string | undefined
let session: string
let pending: Promise<unknown>[]

beforeEach(() => {
  store = memoryStore()
  sent = []
  clock = EARLY
  mailFails = false
  password = PASSWORD
  session = ''
  pending = []
  mailer = {
    inbox: 'inbox@example.com',
    send: async (mail) => {
      if (mailFails) throw new Error('no mail today')
      sent.push(mail)
    },
  }
})

async function call<T = unknown>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const api = createApi({ store, password, mailer, now: () => clock })
  const response = await api(
    new Request(`https://cup.example${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), Cookie: session, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { waitUntil: (work) => void pending.push(work) },
  )
  await Promise.all(pending.splice(0))
  return { status: response.status, headers: response.headers, data: (await response.json()) as T & { error?: string } }
}

const signIn = async () => {
  const { headers } = await call('POST', '/api/login', { password: PASSWORD })
  session = headers.get('set-cookie')!.split(';')[0]!
}
const form = (teamName = 'Coastal Kings') => {
  const input = entry()
  input.sheet.teamName = teamName
  return { key: crypto.randomUUID(), ...input }
}
const register = async (teamName?: string) => {
  const input = form(teamName)
  const result = await call<{ key: string }>('POST', '/api/register', input)
  expect(result.status).toBe(201)
  return input.key
}
const organiser = async () => (await call<OrganiserData>('GET', '/api/organiser')).data
const publicData = async () => (await call<PublicData>('GET', '/api/tournament')).data

describe('registering a team', () => {
  it('holds a place, then shows the captain the PayID, amount and reference', async () => {
    await store.set('settings', { payId: 'cup@example.com', payIdName: 'WFC Organisers' })
    const key = await register()
    const { data } = await call<Entry>('GET', `/api/entry/${key}`)
    expect(data).toMatchObject({
      status: 'pending',
      amountDue: 300,
      payId: 'cup@example.com',
      payIdName: 'WFC Organisers',
      canEdit: true,
    })
    expect(data.reference).toMatch(/^WFC-[A-HJKMNP-Z2-9]{4}$/)
  })

  it('locks in the price on the day of registration', async () => {
    const early = await register('Early Birds')
    clock = new Date('2026-12-31T13:00:00Z')
    const late = await register('Late Risers')
    expect((await call<Entry>('GET', `/api/entry/${early}`)).data.amountDue).toBe(300)
    expect((await call<Entry>('GET', `/api/entry/${late}`)).data.amountDue).toBe(400)
  })

  it('emails the organisers and the captain', async () => {
    await store.set('settings', { payId: 'cup@example.com', alertEmails: 'one@example.com, two@example.com' })
    const key = await register()
    const [alert, receipt] = sent
    expect(alert).toMatchObject({ to: ['one@example.com', 'two@example.com'], replyTo: 'ana@example.com' })
    expect(alert!.text).toContain('0412 345 678')
    expect(alert!.text).toContain('Goalkeeper: Ana Ruiz (1)')
    expect(alert!.text).toContain('Substitute, midfielder: Hana Lee')
    expect(receipt).toMatchObject({ to: ['ana@example.com'], subject: 'Coastal Kings: pay $300 to confirm your place' })
    expect(receipt!.text).toContain('PayID: cup@example.com')
    expect(receipt!.text).toContain(`https://cup.example/entry/${key}`)
  })

  it('still saves the team if email fails, and tells the organisers', async () => {
    mailFails = true
    await register()
    await signIn()
    const { teams, mail } = await organiser()
    expect(teams).toHaveLength(1)
    expect(mail[teams[0]!.id]).toMatchObject({ organisers: 'failed', captain: 'failed' })
  })

  it('escapes anything typed into the form before it reaches an email', async () => {
    await register('<img src=x> & Co')
    expect(sent[0]!.html).toContain('&lt;img src=x&gt; &amp; Co')
    expect(sent[0]!.html).not.toContain('<img')
  })

  it('does not create a second team when the same form is sent twice', async () => {
    const input = form()
    expect((await call('POST', '/api/register', input)).status).toBe(201)
    expect((await call('POST', '/api/register', input)).status).toBe(200)
    await signIn()
    expect((await organiser()).teams).toHaveLength(1)
    expect(sent).toHaveLength(2)
  })

  it('refuses a name that is already taken, however it is typed', async () => {
    await register('Coastal Kings')
    const { status, data } = await call<{ fields: object }>('POST', '/api/register', form('coastal  KINGS!'))
    expect(status).toBe(422)
    expect(data.fields).toEqual({ teamName: 'Another team already has this name.' })
  })

  it('stops when the places run out, and opens again if a team withdraws', async () => {
    await store.set('settings', { maxTeams: 2 })
    await register('One')
    await register('Two')
    const full = await call('POST', '/api/register', form('Three'))
    expect([full.status, full.data.error]).toEqual([409, 'All 2 places are taken.'])
    await signIn()
    const { teams } = await organiser()
    await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { status: 'withdrawn' })
    await register('Three')
  })

  it('stops when organisers close registration', async () => {
    await store.set('settings', { registrationOpen: false })
    expect((await call('POST', '/api/register', form())).data.error).toBe('Registration is closed.')
  })

  it('turns away scripts, oversized data and non-JSON posts', async () => {
    expect((await call('POST', '/api/register', { ...form(), referral: 'x' })).status).toBe(400)
    expect((await call('POST', '/api/register', { ...form(), pad: 'x'.repeat(70_000) })).status).toBe(413)
    expect((await call('POST', '/api/register', form(), { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await call('POST', '/api/register', { ...form(), key: 'guess' })).status).toBe(400)
  })
})

describe('what the public can see', () => {
  it('names a team only once organisers confirm it, and never shares contact details', async () => {
    await store.set('settings', { payId: 'cup@example.com', payIdName: 'WFC Organisers', alertEmails: 'one@example.com' })
    const key = await register()
    let data = await publicData()
    expect(data).toMatchObject({ teams: [], held: 1 })
    expect(JSON.stringify(data)).not.toContain('Coastal Kings')

    await signIn()
    const { teams } = await organiser()
    await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { status: 'confirmed' })
    data = await publicData()
    expect(data.held).toBe(0)
    expect(data.teams[0]).toMatchObject({ name: 'Coastal Kings', formation: '2-3-1' })
    expect(data.teams[0]!.starters[0]).toEqual({ name: 'Ana Ruiz', number: 1, captain: true })

    const all = JSON.stringify(data)
    for (const secret of ['ana@example.com', '0412', key, 'cup@example.com', 'WFC Organisers', 'one@example.com', 'WFC-']) {
      expect(all).not.toContain(secret)
    }
  })

  it('gives nothing away for a wrong entry link', async () => {
    await register()
    for (const guess of [crypto.randomUUID(), 'x', '', '../settings']) {
      expect((await call('GET', `/api/entry/${guess}`)).status).toBe(404)
    }
  })
})

describe('changing a team sheet', () => {
  it('lets the captain change players and contact details, but not the team name', async () => {
    const key = await register()
    const { sheet, captain } = entry()
    sheet.teamName = 'Something Else'
    sheet.starters[6]!.name = 'New Striker'
    captain.mobile = '0499 111 222'
    const { status, data } = await call<Entry>('PUT', `/api/entry/${key}`, { sheet, captain })
    expect(status).toBe(200)
    expect(data.sheet.teamName).toBe('Coastal Kings')
    expect(data.sheet.starters[6]!.name).toBe('New Striker')
    expect(data.captain.mobile).toBe('0499 111 222')
    const wrong = await call<{ fields: object }>('PUT', `/api/entry/${key}`, { sheet, captain: { ...captain, email: '' } })
    expect([wrong.status, wrong.data.fields]).toEqual([422, { 'captain.email': 'Enter an email address.' }])
  })

  it('locks on the day of the tournament', async () => {
    const key = await register()
    clock = new Date('2027-01-22T13:00:00Z')
    expect((await call('PUT', `/api/entry/${key}`, entry())).status).toBe(409)
    expect((await call<Entry>('GET', `/api/entry/${key}`)).data.canEdit).toBe(false)
  })
})

describe('the organiser area', () => {
  it('needs the password', async () => {
    const routes: [string, string][] = [
      ['GET', '/api/organiser'],
      ['PATCH', '/api/organiser/teams/abcdefabcdef'],
      ['DELETE', '/api/organiser/teams/abcdefabcdef'],
      ['PUT', '/api/organiser/settings'],
      ['POST', '/api/organiser/matches'],
      ['PUT', '/api/organiser/groups'],
      ['POST', '/api/organiser/teams'],
      ['PUT', '/api/organiser/matches'],
      ['POST', '/api/organiser/test-email'],
    ]
    for (const [method, path] of routes) expect((await call(method, path, method === 'GET' ? undefined : {})).status).toBe(401)
    expect((await call('POST', '/api/login', { password: 'wrong' })).status).toBe(401)
    session = 'wfc_organiser=9999999999999.deadbeef'
    expect((await call('GET', '/api/organiser')).status).toBe(401)
    await signIn()
    expect((await call('GET', '/api/organiser')).status).toBe(200)
  })

  it('stays locked if no password, or a weak one, is set', async () => {
    for (password of [undefined, '', 'short']) {
      expect((await call('POST', '/api/login', { password: password ?? '' })).status).toBe(503)
      expect((await call('GET', '/api/organiser')).status).toBe(503)
    }
  })

  it('signs people out after two weeks, or when the password changes', async () => {
    await signIn()
    clock = new Date(EARLY.getTime() + 15 * 86_400_000)
    expect((await call('GET', '/api/organiser')).status).toBe(401)
    clock = EARLY
    password = 'a different password'
    expect((await call('GET', '/api/organiser')).status).toBe(401)
  })

  it('keeps the session cookie away from scripts and other sites', async () => {
    const { headers } = await call('POST', '/api/login', { password: PASSWORD })
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(headers.get('set-cookie')).toContain(part)
  })

  it('emails the captain once, when a team is first marked as paid', async () => {
    await register()
    await signIn()
    const { teams } = await organiser()
    sent = []
    await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { status: 'confirmed' })
    await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { note: 'Paid by Ben' })
    expect(sent.map((mail) => mail.subject)).toEqual(['Coastal Kings is confirmed for the Wollongong Football Cup'])
  })

  it('edits and deletes a team', async () => {
    const key = await register()
    await signIn()
    const id = (await organiser()).teams[0]!.id
    const { sheet, captain } = entry()
    sheet.teamName = 'Harbour Kings'
    captain.mobile = '0499 000 111'
    const edited = await call<Registration>('PATCH', `/api/organiser/teams/${id}`, { sheet, captain, amountDue: '250' })
    expect(edited.data).toMatchObject({ amountDue: 250, captain: { mobile: '0499 000 111' }, sheet: { teamName: 'Harbour Kings' } })
    expect((await call('DELETE', `/api/organiser/teams/${id}`)).status).toBe(200)
    expect((await call('GET', `/api/entry/${key}`)).status).toBe(404)
  })

  it('marks a team as paid even when the storage list skips it for a moment', async () => {
    await register()
    await signIn()
    const { id } = (await organiser()).teams[0]!
    store = { ...store, list: async () => [] }
    expect((await call('PATCH', `/api/organiser/teams/${id}`, { status: 'confirmed' })).status).toBe(200)
  })

  it('adds a team that signed up some other way, for the captain to finish', async () => {
    await signIn()
    const wrong = await call<{ fields: object }>('POST', '/api/organiser/teams', { sheet: {}, captain: { mobile: '12' } })
    expect([wrong.status, Object.keys(wrong.data.fields).sort()]).toEqual([422, ['captain.mobile', 'captain.name', 'teamName']])

    const { status, data: team } = await call<Registration>('POST', '/api/organiser/teams', {
      sheet: { teamName: 'Walk Ins' },
      captain: { name: 'Jo Park' },
    })
    expect(status).toBe(201)
    expect(team).toMatchObject({ status: 'pending', amountDue: 300, captain: { name: 'Jo Park', email: '', mobile: '' } })
    expect((await call('POST', '/api/register', form('walk-ins'))).status).toBe(422)

    // The link works like any other captain's, and asks for everything that is missing.
    const link = `/api/entry/${team.key}`
    expect((await call<Entry>('GET', link)).data).toMatchObject({ status: 'pending', reference: team.reference })
    const empty = await call<{ fields: object }>('PUT', link, { captain: team.captain, sheet: team.sheet })
    expect(Object.keys(empty.data.fields)).toEqual(expect.arrayContaining(['captain.email', 'captain.mobile', 'squad']))
    expect((await call('PUT', link, entry())).status).toBe(200)
  })

  it('does not try to email a captain with no address', async () => {
    await signIn()
    const { data: team } = await call<Registration>('POST', '/api/organiser/teams', { sheet: { teamName: 'No Mail' }, captain: { name: 'Jo' } })
    expect((await call('PATCH', `/api/organiser/teams/${team.id}`, { status: 'confirmed' })).status).toBe(200)
    expect(sent).toHaveLength(0)
  })

  it('changes the number of groups, and frees teams from the ones that go', async () => {
    for (const name of ['One', 'Two']) await register(name)
    await signIn()
    const [a, b] = (await organiser()).teams.map((team) => team.id) as [string, string]
    await call('PUT', '/api/organiser/groups', { groups: { [a]: 'A', [b]: 'D' } })
    await call('PUT', '/api/organiser/settings', { groups: 3 })
    const { settings, teams } = await organiser()
    expect(settings.groups).toBe(3)
    expect(teams.map((team) => team.group)).toEqual(['A', null])
    // Five winners cannot fit into a semi-final.
    const bigger = await call<OrganiserData['settings']>('PUT', '/api/organiser/settings', { groups: 5, knockout: 4 })
    expect(bigger.data).toMatchObject({ groups: 5, knockout: 8 })
    expect((await call('PUT', '/api/organiser/settings', { knockout: 6 })).status).toBe(422)
  })

  it('moves only the matches still to play when the day runs late', async () => {
    await signIn()
    const draft = (time: string) => ({ stage: 'group', group: 'A', time, pitch: '', home: { teamId: null, label: '' }, away: { teamId: null, label: '' } })
    const { data } = await call<Match[]>('POST', '/api/organiser/matches', { matches: [draft('10:00'), draft('10:30'), draft('')] })
    await call('PATCH', `/api/organiser/matches/${data[0]!.id}`, { homeScore: 1, awayScore: 0 })
    expect((await call('PUT', '/api/organiser/matches', { minutes: 15 })).status).toBe(200)
    expect((await organiser()).matches.map((match) => match.time)).toEqual(['10:00', '10:45', ''])
    expect((await call('PUT', '/api/organiser/matches', { minutes: 'soon' })).status).toBe(400)
  })

  it('runs a group from draw to table', async () => {
    for (const name of ['One', 'Two']) await register(name)
    await signIn()
    const { teams } = await organiser()
    const [a, b] = teams.map((team) => team.id) as [string, string]
    for (const id of [a, b]) await call('PATCH', `/api/organiser/teams/${id}`, { status: 'confirmed' })
    await call('PUT', '/api/organiser/groups', { groups: { [a]: 'A', [b]: 'A', 'not-an-id': 'A' } })
    const draft = { stage: 'group', group: 'A', home: { teamId: a, label: '' }, away: { teamId: b, label: '' }, time: '10:00', pitch: '' }
    const added = await call<Match[]>('POST', '/api/organiser/matches', { replace: 'group', matches: [draft] })
    expect(added.data).toHaveLength(1)
    const id = added.data[0]!.id

    const early = await call('PATCH', `/api/organiser/matches/${id}`, { final: true })
    expect(early.data.error).toBe('Enter both scores before marking full time.')
    await call('PATCH', `/api/organiser/matches/${id}`, { homeScore: 2, awayScore: '1' })
    const saved = await call<Match>('PATCH', `/api/organiser/matches/${id}`, { final: true })
    expect(saved.data).toMatchObject({ homeScore: 2, awayScore: 1, final: true, home: { teamId: a } })

    const data = await publicData()
    expect(data.teams.map((team) => team.group)).toEqual(['A', 'A'])
    expect(data.matches[0]).toMatchObject({ homeScore: 2, final: true })

    const again = await call<Match[]>('POST', '/api/organiser/matches', { replace: 'group', matches: [draft, draft] })
    expect(again.data).toHaveLength(2)
    expect(again.data.some((match) => match.id === id)).toBe(false)
  })

  it('saves settings and reports the ones that are wrong', async () => {
    await signIn()
    expect((await call('PUT', '/api/organiser/settings', { payId: '0400 000 000', fee: 350 })).status).toBe(200)
    expect((await organiser()).settings).toMatchObject({ payId: '0400 000 000', fee: 350, name: 'Wollongong Football Cup' })
    const wrong = await call<{ fields: object }>('PUT', '/api/organiser/settings', { maxTeams: 0 })
    expect([wrong.status, Object.keys(wrong.data.fields)]).toEqual([422, ['maxTeams']])
  })

  it('sends a test email, or explains why not', async () => {
    await signIn()
    expect((await call<{ to: string[] }>('POST', '/api/organiser/test-email', {})).data.to).toEqual(['inbox@example.com'])
    mailFails = true
    expect((await call('POST', '/api/organiser/test-email', {})).data.error).toContain('no mail today')
    mailer = null
    expect((await call('POST', '/api/organiser/test-email', {})).status).toBe(409)
  })
})
