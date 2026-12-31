import { describe, expect, it } from 'vitest'
import { STARTERS } from '../shared/formations'
import { bankAccount } from '../shared/payment'
import { DEFAULT_SETTINGS } from '../shared/settings'
import { TIEBREAK } from '../shared/standings'
import { readText, studsRule } from '../shared/text'
import { tidyMobile, validateRegistration, validateSettings } from '../shared/validation'
import { entry, players } from './fixtures'

const check = (input: unknown) => validateRegistration(input, DEFAULT_SETTINGS)
const errorsOf = (input: unknown) => {
  const result = check(input)
  return result.ok ? {} : result.errors
}

describe('registration checks', () => {
  it('accepts a full entry and tidies it', () => {
    const input = entry()
    input.sheet.teamName = '  Coastal   Kings '
    input.captain.mobile = '+61 412 345 678'
    const result = check(input)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.sheet.teamName).toBe('Coastal Kings')
    expect(result.value.captain.mobile).toBe('0412 345 678')
    // The server gives players their ids. It never takes them from a form.
    expect(result.value.sheet.starters[0]).toEqual({ id: '', name: 'Ana Ruiz', number: 1 })
    expect(result.value.sheet.subs).toEqual([{ id: '', name: 'Hana Lee', number: null, line: 'MID' }])
  })

  it('asks for the team name, captain and every starter', () => {
    expect(Object.keys(errorsOf({})).sort()).toEqual(
      [
        'captain.email',
        'captain.mobile',
        'captain.name',
        'squad',
        'teamName',
        ...players.map((_, i) => `starters.${i}.name`),
      ].sort(),
    )
  })

  it('treats shirt numbers as optional but not repeated or out of range', () => {
    const blank = entry()
    blank.sheet.starters.forEach((player) => (player.number = ''))
    expect(check(blank).ok).toBe(true)

    const repeated = entry()
    repeated.sheet.subs[0]!.number = '1'
    expect(errorsOf(repeated)).toEqual({ 'subs.0.number': 'Ana Ruiz already has 1.' })

    for (const wrong of ['0', '100', '7a', '-3', '1.5']) {
      const input = entry()
      input.sheet.starters[2]!.number = wrong
      expect(errorsOf(input)).toHaveProperty(['starters.2.number'])
    }
  })

  it('holds a squad to 10 players', () => {
    const input = entry()
    input.sheet.subs = ['H', 'I', 'J', 'K'].map((name) => ({ name, number: '', line: 'DEF' }))
    expect(errorsOf(input).squad).toBe('A squad can have up to 10 players. You have 11.')
  })

  it('keeps names in any script and strips hidden control characters', () => {
    const input = entry()
    input.sheet.teamName = 'উলংগং ওয়ারিয়র্স'
    input.sheet.starters[1]!.name = "Siobhán O'Neill\u202E\u0007"
    const result = check(input)
    expect(result.ok && result.value.sheet.teamName).toBe('উলংগং ওয়ারিয়র্স'.normalize('NFC'))
    expect(result.ok && result.value.sheet.starters[1]!.name).toBe("Siobhán O'Neill")
  })

  it.each([
    ['0412345678', '0412 345 678'],
    ['61412345678', '0412 345 678'],
    ['+61 (0)412-345-678', '0412 345 678'],
    ['+44 7700 900123', '+447700900123'],
    ['412', null],
    ['02 4221 3000', null],
    ['call me', null],
    ['', null],
  ])('mobile %s becomes %s', (input, output) => expect(tidyMobile(input)).toBe(output))

  it.each(['sam', 'sam@', 'sam@example', 'a@b.com,c@d.com', 'Sam <sam@example.com>', 'sam@example.com\nBcc: x@y.com'])(
    'rejects the email %j',
    (email) => {
      const input = entry()
      input.captain.email = email
      expect(errorsOf(input)).toHaveProperty(['captain.email'])
    },
  )
})

describe('settings checks', () => {
  it('saves the fields it is given and leaves the rest alone', () => {
    const result = validateSettings({ payId: ' pay@example.com ', fee: '450', earlyFee: '' }, DEFAULT_SETTINGS)
    expect(result).toEqual({
      ok: true,
      value: { ...DEFAULT_SETTINGS, payId: 'pay@example.com', fee: 450, earlyFee: null },
    })
  })

  it('explains what is wrong', () => {
    const result = validateSettings(
      { name: '', date: '2027-02-30', maxTeams: '1', fee: 'free', alertEmails: 'ok@example.com, nope', squadMin: 12 },
      DEFAULT_SETTINGS,
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors).sort()).toEqual(['alertEmails', 'date', 'fee', 'maxTeams', 'name', 'squadMin'])
  })

  it('keeps the chosen stats, in their usual order', () => {
    const chosen = (stats: unknown) => {
      const result = validateSettings({ stats }, DEFAULT_SETTINGS)
      return result.ok && result.value.stats
    }
    expect(DEFAULT_SETTINGS.stats).toHaveLength(6)
    expect(chosen(['cards', 'goals', 'goals', 'shots'])).toEqual(['goals', 'cards'])
    expect(chosen([])).toEqual([])
    expect(chosen('goals')).toEqual([])
  })

  it('reduces an Instagram link to the handle, however long the link is', () => {
    const links = ['example.cup', '@example.cup', 'instagram.com/example.cup', 'https://www.instagram.com/example.cup/?hl=en', `https://www.instagram.com/example.cup?igsh=${'x'.repeat(60)}`]
    for (const contactInstagram of links) {
      const result = validateSettings({ contactInstagram }, DEFAULT_SETTINGS)
      expect(result.ok && result.value.contactInstagram).toBe('example.cup')
    }
  })

  it('tidies a BSB and account number, and needs both', () => {
    const check = (input: object) => {
      const result = validateSettings(input, DEFAULT_SETTINGS)
      return result.ok ? [result.value.bsb, result.value.accountNumber] : result.errors
    }
    for (const bsb of ['000000', '000-000', ' 000 000 ', '000\u2013000']) {
      expect(check({ bsb, accountNumber: '12-3456 789' })).toEqual(['000-000', '123456789'])
    }
    expect(check({ bsb: '', accountNumber: '' })).toEqual(['', ''])
    expect(check({ bsb: '000-000' })).toEqual({ accountNumber: 'Add the account number that goes with the BSB.' })
    expect(check({ accountNumber: '12345678' })).toEqual({ bsb: 'Add the BSB that goes with the account number.' })
    expect(check({ bsb: '00-000', accountNumber: '12345678' })).toEqual({ bsb: 'A BSB is 6 digits, like 123-456.' })
    expect(check({ bsb: '000-000', accountNumber: 'cup@example.com' })).toEqual({ accountNumber: 'Use only the account number, 4 to 10 digits.' })
  })

  it('tells a bank account from a PayID', () => {
    for (const text of ['BSB: 000000 ac: 123456789', 'bsb 000-000 account 123 456 789', 'BSB:000 000, Acc No. 123456789', 'BSB 000\u2013000 A/C 1234-56789', 'BSB000000 123456789']) {
      expect(bankAccount(text)).toEqual({ bsb: '000-000', accountNumber: '123456789' })
      expect(validateSettings({ payId: text }, DEFAULT_SETTINGS)).toMatchObject({ ok: false, errors: { payId: expect.stringContaining('bank account') } })
    }
    for (const text of ['', 'cup@example.com', 'bsb000000@example.com', '0491 570 006', '+61 491 570 006', '12 345 678 901', 'BSB: 00000 ac: 1234', 'BSB 000000', 'BSB 000000 ac 123456789 or cup@example.com']) {
      expect(bankAccount(text)).toBeNull()
      expect(validateSettings({ payId: text }, DEFAULT_SETTINGS).ok).toBe(true)
    }
  })

  it('keeps the line breaks in the terms', () => {
    const result = validateSettings({ terms: ' Paying\r\nPay first.\r\n\r\nPlay\u0007ing\r\nHave fun. ' }, DEFAULT_SETTINGS)
    expect(result.ok && result.value.terms).toBe('Paying\nPay first.\n\nPlaying\nHave fun.')
    expect(validateSettings({ terms: 'x'.repeat(20_001) }, DEFAULT_SETTINGS)).toEqual({ ok: false, errors: { terms: 'Keep this under 20,000 characters.' } })
  })
})

describe('longer texts', () => {
  it('reads headings, dot points and numbered lines', () => {
    expect(readText('Welcome.\n\n# On the field\n- Seven a side\n• Rolling subs\n\n1. Win the toss\n2) Kick off\nHave fun!\n3. Shake hands\n#Fouls')).toEqual([
      { text: 'Welcome.' },
      { heading: 'On the field' },
      { items: ['Seven a side', 'Rolling subs'], start: null },
      { items: ['Win the toss', 'Kick off'], start: 1 },
      { text: 'Have fun!' },
      { items: ['Shake hands'], start: 3 },
      { heading: 'Fouls' },
    ])
    expect(readText('  \n\n ')).toEqual([])
  })

  it('leaves ordinary lines alone', () => {
    for (const text of ['7-a-side, 10 players a squad', '-5 degrees', '2027 is the first year', '10am kick-off']) expect(readText(text)).toEqual([{ text }])
  })

  it('starts with rules and terms to check', () => {
    const headings = (text: string) => readText(text).flatMap((part) => ('heading' in part ? [part.heading] : []))
    expect(headings(DEFAULT_SETTINGS.terms)).toEqual(['Registering', 'Paying', 'If your plans change', 'If our plans change', 'On the day', 'Prizes', 'Your details', 'This website'])
    expect(headings(DEFAULT_SETTINGS.rules)).toEqual(['Teams and subs', 'Match time', 'On the pitch', 'Fouls and cards', 'Respect', 'Points and knockouts'])
  })

  it('puts up the sign while a rule says no studs', () => {
    expect(studsRule(DEFAULT_SETTINGS.rules)).toEqual({ ban: 'Strictly no studded boots', more: 'Turf shoes with small rubber studs are fine.' })
    expect(studsRule('# Boots\n1. No metal studs')).toEqual({ ban: 'No metal studs', more: '' })
    expect(studsRule('Wear flat shoes. No studs! Thank you.')).toEqual({ ban: 'No studs!', more: 'Wear flat shoes. Thank you.' })
    for (const rules of ['', 'Moulded studs are fine.', 'There is no offside. Studs are fine.']) expect(studsRule(rules)).toBeUndefined()
  })

  it('has rules that match how the site runs the cup', () => {
    const { rules, squadMax } = DEFAULT_SETTINGS
    expect(rules).toContain(`${STARTERS} players on the pitch, including the goalkeeper, and up to ${squadMax - STARTERS} subs`)
    expect(rules).toContain('A win is worth 3 points, a draw 1 and a loss 0.')
    expect(TIEBREAK).toBe('Ranked on points, then goal difference, then goals scored.')
    expect(rules).toContain('Teams level on points are ranked on goal difference, then goals scored.')
  })
})
