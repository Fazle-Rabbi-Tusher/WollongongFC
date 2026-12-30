import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/settings'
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
    expect(result.value.sheet.starters[0]).toEqual({ name: 'Ana Ruiz', number: 1 })
    expect(result.value.sheet.subs).toEqual([{ name: 'Hana Lee', number: null, line: 'MID' }])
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

  it('reduces an Instagram link to the handle, however long the link is', () => {
    const links = ['example.cup', '@example.cup', 'instagram.com/example.cup', 'https://www.instagram.com/example.cup/?hl=en', `https://www.instagram.com/example.cup?igsh=${'x'.repeat(60)}`]
    for (const contactInstagram of links) {
      const result = validateSettings({ contactInstagram }, DEFAULT_SETTINGS)
      expect(result.ok && result.value.contactInstagram).toBe('example.cup')
    }
  })
})
