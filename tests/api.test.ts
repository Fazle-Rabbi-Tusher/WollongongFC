import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from '../server/api'
import type { Mail, Mailer } from '../server/mail'
import { memoryStore, type Store } from '../server/store'
import { leaders } from '../shared/stats'
import type { Entry, Mailbox, Match, OrganiserData, PublicData, Registration, Report, Settings, TeamSheet } from '../shared/types'
import { entry } from './fixtures'

const PASSWORD = 'correct horse battery'
const EARLY = new Date('2026-12-30T02:00:00Z')

let store: Store
let sent: Mail[]
let clock: Date
let mailer: Mailer | null
let mailFails: false | Error
/** Every account the server has tried to send from. */
let opened: Mailbox[]
let password: string | undefined
let session: string
let pending: Promise<unknown>[]

beforeEach(() => {
  store = memoryStore()
  sent = []
  clock = EARLY
  mailFails = false
  opened = []
  password = PASSWORD
  session = ''
  pending = []
  mailer = mailerFor('inbox@example.com')
})

const mailerFor = (inbox: string): Mailer => ({
  inbox,
  send: async (mail) => {
    if (mailFails) throw mailFails
    sent.push(mail)
  },
})
const connect = (mailbox: Mailbox) => {
  opened.push(mailbox)
  return mailerFor(mailbox.address)
}
const refusal = (code: string) => Object.assign(new Error('535 raw words from the mail server'), { code })

async function call<T = unknown>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const api = createApi({ store, password, mailer, connect, now: () => clock })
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

  it('moves a bank account that was typed as the PayID into its own boxes', async () => {
    await store.set('settings', { payId: 'BSB: 000000 ac: 123456789', payIdName: 'WFC Organisers' })
    const key = await register()
    const bank = { payId: '', bsb: '000-000', accountNumber: '123456789', payIdName: 'WFC Organisers' }
    expect((await call<Entry>('GET', `/api/entry/${key}`)).data).toMatchObject(bank)
    expect(sent[1]!.text).toContain('BSB: 000-000\nAccount number: 123456789\nAccount name: WFC Organisers')
    await signIn()
    expect((await organiser()).settings).toMatchObject(bank)
    expect((await call<Settings>('PUT', '/api/organiser/settings', { venue: 'Main oval' })).data).toMatchObject({ ...bank, venue: 'Main oval' })
  })

  it('gives captains the bank account too, or only that, or neither', async () => {
    const key = await register()
    const view = async () => (await call<Entry>('GET', `/api/entry/${key}`)).data
    expect(await view()).toMatchObject({ payId: '', bsb: '', accountNumber: '' })
    expect(sent[1]!.text).toContain('The organisers will send you the payment details shortly.')

    await signIn()
    await call('PUT', '/api/organiser/settings', { bsb: '000 000', accountNumber: '1234 5678', payIdName: 'WFC Organisers' })
    expect(await view()).toMatchObject({ payId: '', bsb: '000-000', accountNumber: '12345678', payIdName: 'WFC Organisers' })
    await register('Bank Only')
    expect(sent[3]!.subject).toBe('Bank Only is registered for the Wollongong Football Cup')
    expect(sent[3]!.text).toContain('BSB: 000-000\nAccount number: 12345678\nAccount name: WFC Organisers\nAmount: $300')
    expect(sent[3]!.text).not.toMatch(/PayID|not both/)

    await call('PUT', '/api/organiser/settings', { payId: 'cup@example.com' })
    await register('Either Way')
    expect(sent[5]!.text).toContain('PayID: cup@example.com\nBSB: 000-000')
    expect(sent[5]!.text).toContain('Pay the PayID or the bank account, not both.')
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
    expect(receipt).toMatchObject({ to: ['ana@example.com'], subject: 'Coastal Kings is registered for the Wollongong Football Cup' })
    expect(receipt!.text).toContain('PayID: cup@example.com')
    expect(receipt!.text).toContain(`https://cup.example/entry/${key}`)
  })

  it('still saves the team if email fails, and tells the organisers', async () => {
    mailFails = new Error('no mail today')
    await register()
    await signIn()
    const { teams, mail } = await organiser()
    expect(teams).toHaveLength(1)
    expect(mail[teams[0]!.id]).toMatchObject({ organisers: 'failed', captain: 'failed' })
  })

  it('tells the captain about the email from the first moment, but not for ever if it never goes', async () => {
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    const real = mailerFor('inbox@example.com')
    const send = vi.fn(async (...args: Parameters<Mailer['send']>) => {
      await held
      await real.send(...args)
    })
    mailer = { ...real, send }
    const input = form()
    const registering = call('POST', '/api/register', input)
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))

    const emailed = async () => (await call<Entry>('GET', `/api/entry/${input.key}`)).data.emailed
    expect([await emailed(), sent.length]).toEqual([true, 0])
    clock = new Date(EARLY.getTime() + 121_000)
    expect(await emailed()).toBe(false)
    await signIn()
    expect(Object.values((await organiser()).mail)).toEqual([expect.objectContaining({ organisers: 'failed', captain: 'failed' })])

    release()
    await registering
    expect([await emailed(), sent.length]).toEqual([true, 2])
  })

  it('takes a team only once its captain agrees to the terms and rules, if there are any', async () => {
    const { agreed: _tick, ...unticked } = form()
    for (const body of [unticked, { ...unticked, agreed: false }, { ...unticked, agreed: 'true' }]) {
      const { status, data } = await call<{ fields: object }>('POST', '/api/register', body)
      expect([status, Object.keys(data.fields)]).toEqual([422, ['agreed']])
      expect(data.error).toBe('Reload this page. There is now a box to tick before you can register.')
    }
    expect((await call('POST', '/api/register', { ...unticked, agreed: true })).status).toBe(201)
    await signIn()
    expect((await organiser()).teams.map((team) => team.agreed)).toEqual([true])

    const other = { ...unticked, key: crypto.randomUUID(), sheet: { ...unticked.sheet, teamName: 'Nothing to Tick' } }
    for (const left of ['terms', 'rules']) {
      await call('PUT', '/api/organiser/settings', { terms: '', rules: '', [left]: 'Be kind.' })
      expect((await call('POST', '/api/register', other)).status).toBe(422)
    }
    await call('PUT', '/api/organiser/settings', { terms: '', rules: '' })
    expect((await call('POST', '/api/register', other)).status).toBe(201)
    expect((await organiser()).teams.map((team) => team.agreed)).toEqual([true, undefined])
  })

  it('does not mention an email while email is off', async () => {
    mailer = null
    const key = await register()
    expect((await call<Entry>('GET', `/api/entry/${key}`)).data.emailed).toBe(false)
  })

  it('sends emails that spam filters can read, with no white text that looks hidden', async () => {
    await register()
    for (const { html } of sent) {
      expect(html).not.toMatch(/[;"]background:/)
      for (const [style] of html.matchAll(/style="[^"]*[;"]color:#ffffff[^"]*"/g)) expect(style).toContain('background-color:')
    }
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
    const secrets: Partial<Settings> = { payId: 'cup@example.com', bsb: '000-111', accountNumber: '55667788', payIdName: 'WFC Organisers', alertEmails: 'one@example.com' }
    await store.set('settings', secrets)
    await store.set('mailbox', { address: 'sender@example.com', password: 'abcdabcdabcdabcd' } satisfies Mailbox)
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
    expect(data.teams[0]!.starters[0]).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{13}$/), name: 'Ana Ruiz', number: 1, captain: true })

    const all = JSON.stringify(data)
    for (const secret of ['ana@example.com', '0412', key, ...Object.values(secrets), 'sender@example.com', 'abcdabcd', 'WFC-']) {
      expect(all).not.toContain(secret)
    }
    for (const setting of Object.keys(secrets)) expect(data.settings).not.toHaveProperty(setting)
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
      ['PUT', '/api/organiser/mailbox'],
      ['DELETE', '/api/organiser/mailbox'],
      ['POST', '/api/organiser/teams/abcdefabcdef/email'],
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
    const paid = await call<{ emailed: string }>('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { status: 'confirmed' })
    await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { note: 'Paid by Ben' })
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ to: ['ana@example.com'], subject: 'Coastal Kings is confirmed for the Wollongong Football Cup' })
    expect(paid.data.emailed).toBe('sent')
    expect((await organiser()).mail[teams[0]!.id]).toMatchObject({ organisers: 'sent', captain: 'sent', confirmed: 'sent' })
  })

  it('says when that email did not go through, and can send it again', async () => {
    await register()
    await signIn()
    const { id } = (await organiser()).teams[0]!
    mailFails = refusal('EAUTH')
    const paid = await call<Registration & { emailed: string }>('PATCH', `/api/organiser/teams/${id}`, { status: 'confirmed' })
    expect([paid.status, paid.data.status, paid.data.emailed]).toEqual([200, 'confirmed', 'failed'])
    expect((await organiser()).mail[id]).toMatchObject({ captain: 'sent', confirmed: 'failed' })
    const again = await call('POST', `/api/organiser/teams/${id}/email`, {})
    expect([again.status, again.data.error]).toEqual([502, 'That address and app password were not accepted. Check both, or create a new app password.'])

    mailFails = false
    sent = []
    expect((await call('POST', `/api/organiser/teams/${id}/email`, {})).status).toBe(200)
    expect(sent.map((mail) => mail.to)).toEqual([['ana@example.com']])
    expect((await organiser()).mail[id]).toMatchObject({ captain: 'sent', confirmed: 'sent' })
  })

  it('only sends that email to teams that are paid', async () => {
    await register()
    await signIn()
    const { id } = (await organiser()).teams[0]!
    sent = []
    expect((await call('POST', `/api/organiser/teams/${id}/email`, {})).status).toBe(409)
    expect((await call('POST', '/api/organiser/teams/abcdefabcdef/email', {})).status).toBe(404)
    expect(sent).toHaveLength(0)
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
    const paid = await call('PATCH', `/api/organiser/teams/${team.id}`, { status: 'confirmed' })
    expect(paid.status).toBe(200)
    expect(paid.data).not.toHaveProperty('emailed')
    expect((await call('POST', `/api/organiser/teams/${team.id}/email`, {})).data.error).toBe('This captain has no email address.')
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
    mailFails = new Error('no mail today')
    expect((await call('POST', '/api/organiser/test-email', {})).data.error).toContain('no mail today')
    mailFails = refusal('ETIMEDOUT')
    expect((await call('POST', '/api/organiser/test-email', {})).data.error).toBe('The mail server did not answer. Wait a minute, then try again.')
    mailer = null
    expect((await call('POST', '/api/organiser/test-email', {})).status).toBe(409)
  })
})

describe('who scored', () => {
  let home: Registration
  let away: Registration
  let match: Match
  const patch = async (body: object) => {
    const { status, data } = await call<Match>('PATCH', `/api/organiser/matches/${match.id}`, body)
    expect(status).toBe(200)
    return data
  }
  const ref = (team: Registration, index: number) => {
    const { id, name } = team.sheet.starters[index]!
    return { id, name, teamId: team.id }
  }
  const goals = (...list: object[]) => ({ goals: list, yellow: [], red: [] })
  const resave = (team: Registration, change: (sheet: TeamSheet) => void) => {
    const sheet = structuredClone(team.sheet)
    change(sheet)
    return call<Registration>('PATCH', `/api/organiser/teams/${team.id}`, { sheet })
  }

  beforeEach(async () => {
    for (const name of ['One', 'Two']) await register(name)
    await signIn()
    const { teams } = await organiser()
    ;[home, away] = teams as [Registration, Registration]
    for (const { id } of teams) await call('PATCH', `/api/organiser/teams/${id}`, { status: 'confirmed' })
    const draft = { stage: 'group', group: 'A', home: { teamId: home.id, label: '' }, away: { teamId: away.id, label: '' }, time: '10:00', pitch: '' }
    match = (await call<Match[]>('POST', '/api/organiser/matches', { matches: [draft] })).data[0]!
    await patch({ homeScore: 0, awayScore: 0 })
  })

  it('gives every player an id of their own', async () => {
    const ids = [home, away].flatMap(({ sheet }) => [...sheet.starters, ...sheet.subs]).map((player) => player!.id)
    expect(new Set(ids).size).toBe(16)
    expect(match).not.toHaveProperty('report')
  })

  it('takes the player from the team sheet, not from what it is sent', async () => {
    const forged = { ...ref(home, 6), name: 'Someone Else', teamId: 'nowhere' }
    const saved = await patch({
      homeScore: 1,
      report: { home: { ...goals({ by: forged, assist: null }), yellow: [forged, { id: 'nobody' }, null], red: 'x' }, best: forged },
    })
    expect(saved.report).toEqual({
      home: { goals: [{ by: ref(home, 6), assist: null }], yellow: [ref(home, 6)], red: [] },
      away: { goals: [], yellow: [], red: [] },
      best: ref(home, 6),
    })
  })

  it('refuses goals that cannot be right', async () => {
    const [scorer, other, opponent] = [ref(home, 5), ref(home, 6), ref(away, 5)]
    const saved = await patch({
      homeScore: 4,
      report: {
        home: goals(
          { by: scorer, assist: scorer },
          { by: opponent, assist: null },
          { by: 'own', assist: other },
          { by: null, assist: other },
          { by: scorer, assist: other },
        ),
      },
    })
    expect(saved.report!.home.goals).toEqual([
      { by: scorer, assist: null },
      { by: null, assist: null },
      { by: 'own', assist: null },
      { by: null, assist: null },
    ])
  })

  it('saves each part by itself, so two people can fill in one match', async () => {
    await patch({ homeScore: 1, awayScore: 1, report: { home: goals({ by: ref(home, 6), assist: ref(home, 5) }) } })
    await patch({ report: { away: goals({ by: ref(away, 6), assist: null }) } })
    const { report, final } = await patch({ homeScore: 1, awayScore: 1, final: true })
    expect(final).toBe(true)
    expect(report).toMatchObject({ home: { goals: [{ by: ref(home, 6), assist: ref(home, 5) }] }, away: { goals: [{ by: ref(away, 6) }] } })
  })

  it('drops the last goal with the score, and everything once the score is cleared', async () => {
    await patch({ homeScore: 2, report: { home: goals({ by: ref(home, 6), assist: null }, { by: ref(home, 5), assist: null }), best: ref(home, 6) } })
    expect((await patch({ homeScore: 1 })).report!.home.goals).toEqual([{ by: ref(home, 6), assist: null }])
    expect(await patch({ homeScore: null, awayScore: null })).not.toHaveProperty('report')
    expect(await patch({ homeScore: 0, awayScore: 0 })).not.toHaveProperty('report')
  })

  it('keeps goals with a player whose details are corrected, and not with a new player', async () => {
    await patch({ homeScore: 3, report: { home: goals(...[6, 5, 4].map((i) => ({ by: ref(home, i), assist: null }))) } })
    const { data } = await resave(home, ({ starters }) => {
      starters[6] = { ...starters[6]!, name: 'Augustus Hale', number: 20 }
      starters[5] = { ...starters[5]!, name: 'Fin Ortiz' }
      starters[4] = { ...starters[4]!, name: 'Zoe Quinn' }
      ;[starters[1], starters[5]] = [starters[5]!, starters[1]!]
    })
    const [was, now] = [home.sheet.starters, data.sheet.starters]
    // "Fin" for "Finn" is the same person, now at the back. "Augustus" and "Zoe" could be anybody.
    expect(now[1]).toMatchObject({ id: was[5]!.id, name: 'Fin Ortiz' })
    expect(now[5]!.id).toBe(was[1]!.id)
    expect(was.map((player) => player!.id)).not.toContain(now[4]!.id)

    const { teams, matches } = await publicData()
    expect(leaders('goals', teams, matches).map((row) => [row.name, row.player?.name])).toEqual([
      ['Eli Ward', undefined],
      ['Fin Ortiz', 'Fin Ortiz'],
      ['Gus Hale', undefined],
    ])
  })

  it('works for teams that registered before players had ids', async () => {
    const strip = <T extends object>(player: T | null) => player && { ...player, id: undefined }
    const { starters, subs } = home.sheet
    await store.set(`teams/${home.id}`, { ...home, sheet: { ...home.sheet, starters: starters.map(strip), subs: subs.map(strip) } })
    const old = (await organiser()).teams.find((team) => team.id === home.id)!
    expect(old.sheet.starters[6]!.id).toBe(`${home.id}-6`)
    await patch({ homeScore: 1, report: { home: goals({ by: ref(old, 6), assist: null }) } })
    const { data } = await resave(old, (sheet) => void (sheet.starters[6]!.number = 77))
    expect(data.sheet.starters[6]).toMatchObject({ id: `${home.id}-6`, number: 77 })
  })

  it('names nobody from a team that is not public', async () => {
    const captain = ref(away, 0)
    await patch({
      homeScore: 1,
      awayScore: 1,
      report: { home: goals({ by: ref(home, 6), assist: null }), away: { goals: [{ by: captain, assist: ref(away, 1) }], yellow: [captain], red: [captain] }, best: captain },
    })
    await call('PATCH', `/api/organiser/teams/${away.id}`, { status: 'pending' })
    const { matches } = await publicData()
    const hidden: Report = { home: { goals: [{ by: ref(home, 6), assist: null }], yellow: [], red: [] }, away: { goals: [{ by: null, assist: null }], yellow: [], red: [] }, best: null }
    expect(matches[0]).toMatchObject({ awayScore: 1, report: hidden })
    expect(JSON.stringify(matches)).not.toContain(captain.id)
    // The organisers still see it, and it is back once the team is.
    expect((await organiser()).matches[0]!.report!.best).toEqual(captain)
  })
})

describe('turning on email from the organiser area', () => {
  const account = { address: 'sender@example.com', password: 'abcd efgh ijkl mnop' }
  beforeEach(async () => {
    mailer = null
    await signIn()
  })

  it('starts off, and marking a team as paid still works', async () => {
    const key = await register()
    const { mailbox, teams } = await organiser()
    expect(mailbox).toBeNull()
    const paid = await call('PATCH', `/api/organiser/teams/${teams[0]!.id}`, { status: 'confirmed' })
    expect([paid.status, 'emailed' in paid.data]).toEqual([200, false])
    expect((await call('POST', `/api/organiser/teams/${teams[0]!.id}/email`, {})).data.error).toBe('Email is not set up yet.')
    expect((await call<Entry>('GET', `/api/entry/${key}`)).data.emailed).toBe(false)
    expect(sent).toHaveLength(0)
  })

  it('sends a test, then emails captains by itself', async () => {
    const done = await call<{ to: string[] }>('PUT', '/api/organiser/mailbox', account)
    expect([done.status, done.data]).toEqual([200, { to: ['sender@example.com'] }])
    expect(opened).toEqual([{ address: 'sender@example.com', password: 'abcdefghijklmnop' }])
    expect(sent.map((mail) => mail.subject)).toEqual(['Test from the Wollongong Football Cup site'])

    const key = await register()
    expect(sent.slice(1).map((mail) => mail.to)).toEqual([['sender@example.com'], ['ana@example.com']])
    expect((await call<Entry>('GET', `/api/entry/${key}`)).data.emailed).toBe(true)
    const { id } = (await organiser()).teams[0]!
    expect((await call<{ emailed: string }>('PATCH', `/api/organiser/teams/${id}`, { status: 'confirmed' })).data.emailed).toBe('sent')
    expect(sent.at(-1)).toMatchObject({ to: ['ana@example.com'], subject: 'Coastal Kings is confirmed for the Wollongong Football Cup' })
  })

  it('stays off if the test does not go out', async () => {
    mailFails = refusal('EAUTH')
    const refused = await call<{ fields: object }>('PUT', '/api/organiser/mailbox', account)
    expect([refused.status, refused.data]).toEqual([
      502,
      { error: 'Email is still off.', fields: { password: 'That address and app password were not accepted. Check both, or create a new app password.' } },
    ])
    expect((await organiser()).mailbox).toBeNull()
    expect(await store.get('mailbox')).toBeNull()
  })

  it('never tries a normal password', async () => {
    for (const password of ['', 'MyDog2019!', 'abcdefghijklmno', 'abcdefghijklmnopq', 'abcd1234abcd1234']) {
      const { status, data } = await call<{ fields: object }>('PUT', '/api/organiser/mailbox', { ...account, password })
      expect([status, Object.keys(data.fields)]).toEqual([422, ['password']])
    }
    expect((await call<{ fields: object }>('PUT', '/api/organiser/mailbox', { password: account.password })).data.fields).toHaveProperty('address')
    expect(opened).toHaveLength(0)
  })

  it('never shows the app password again, and can be turned off', async () => {
    await call('PUT', '/api/organiser/mailbox', account)
    const data = await organiser()
    expect(data.mailbox).toEqual({ address: 'sender@example.com', setInNetlify: false })
    expect(JSON.stringify(data)).not.toMatch(/abcd|mnop/)
    expect((await call('DELETE', '/api/organiser/mailbox')).status).toBe(200)
    expect((await organiser()).mailbox).toBeNull()
    await register()
    expect(sent).toHaveLength(1)
  })

  it('leaves a mailbox that is set in Netlify alone', async () => {
    mailer = mailerFor('inbox@example.com')
    expect((await call('PUT', '/api/organiser/mailbox', account)).status).toBe(409)
    expect((await organiser()).mailbox).toEqual({ address: 'inbox@example.com', setInNetlify: true })
    expect(opened).toHaveLength(0)
  })
})
