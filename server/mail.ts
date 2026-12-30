import { formatDate, formatTimeRange, money } from '../shared/format'
import { FORMATIONS, LINE_NAMES } from '../shared/formations'
import { canPay, waysToPay } from '../shared/payment'
import type { Registration, Settings } from '../shared/types'

export interface Mail {
  to: string[]
  subject: string
  text: string
  html: string
  replyTo?: string
}

export interface Mailer {
  /** Where organiser alerts go if no addresses are set. */
  inbox: string
  send(mail: Mail, fromName: string): Promise<void>
}

/** What went wrong with an email, in words an organiser can act on. */
export function mailProblem(error: unknown): string {
  const { code, message } = error instanceof Error ? (error as Error & { code?: string }) : {}
  if (code === 'EAUTH') return 'That address and app password were not accepted. Check both, or create a new app password.'
  if (code && ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ETLS'].includes(code)) {
    return 'The mail server did not answer. Wait a minute, then try again.'
  }
  return `The mail server refused it: ${message ?? 'unknown error'}`
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

const INK = '#14160f'
const GREEN = '#2f7a1c'
const BLUE = '#3553c4'
const PAPER = '#e9ece5'

type Row = [label: string, value: string, href?: string]

const rowsHtml = (rows: Row[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:20px 0">${rows
    .map(
      ([label, value, href]) =>
        `<tr><td style="padding:10px 12px 10px 0;border-top:1px solid #d5d9d0;color:#5a6152;font-size:14px;width:34%;vertical-align:top">${escape(label)}</td><td style="padding:10px 0;border-top:1px solid #d5d9d0;font-size:16px;font-weight:bold;word-break:break-word">${
          href ? `<a href="${escape(href)}" style="color:${BLUE}">${escape(value)}</a>` : escape(value)
        }</td></tr>`,
    )
    .join('')}</table>`

const rowsText = (rows: Row[]) => rows.map(([label, value]) => `${label}: ${value}`).join('\n')

/** Spam filters take white text for hidden text unless its background is spelled out like this, never as plain `background`. */
const on = (colour: string) => `background-color:${colour}`

const page = (settings: Settings, title: string, body: string) =>
  `<!doctype html><html lang="en"><body bgcolor="${PAPER}" style="margin:0;${on(PAPER)};font-family:Arial,Helvetica,sans-serif;color:${INK}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;${on('#ffffff')}"><tr><td bgcolor="${GREEN}" style="${on(GREEN)};color:#ffffff;padding:18px 28px;font-size:15px;font-weight:bold">${escape(settings.name)}</td></tr><tr><td style="padding:28px;font-size:16px;line-height:1.5"><h1 style="font-size:26px;line-height:1.15;margin:0 0 12px">${escape(title)}</h1>${body}</td></tr></table></td></tr></table></body></html>`

const paragraph = (text: string) => `<p style="margin:0 0 12px">${escape(text)}</p>`
const button = (label: string, href: string) =>
  `<p style="margin:20px 0 0"><a href="${escape(href)}" style="display:inline-block;${on(INK)};color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 20px">${escape(label)}</a></p>`

const when = (settings: Settings) =>
  [formatDate(settings.date), formatTimeRange(settings.startTime, settings.endTime), settings.venue].filter(Boolean).join(', ')

const firstName = (name: string) => name.split(' ')[0] ?? name

/** Who plays where, for the organisers' copy. */
export function squadRows(team: Registration): { position: string; name: string; number: string }[] {
  const { spots } = FORMATIONS[team.sheet.formation]
  const starters = team.sheet.starters.flatMap((player, i) =>
    player ? [{ position: spots[i]!.name, name: player.name, number: player.number === null ? '' : String(player.number) }] : [],
  )
  const subs = team.sheet.subs.map((player) => ({
    position: `Substitute, ${LINE_NAMES[player.line].toLowerCase()}`,
    name: player.name,
    number: player.number === null ? '' : String(player.number),
  }))
  return [...starters, ...subs]
}

export function organiserMail(team: Registration, settings: Settings, origin: string, to: string[]): Mail {
  const { captain, sheet, reference } = team
  const rows: Row[] = [
    ['Captain', captain.name],
    ['Mobile', captain.mobile, `tel:${captain.mobile.replace(/\s/g, '')}`],
    ['Email', captain.email, `mailto:${captain.email}`],
    ['Amount due', team.amountDue === null ? 'Not set' : money(team.amountDue)],
    ['Payment reference', reference],
    ['Formation', sheet.formation],
  ]
  const squad = squadRows(team)
  const link = `${origin}/organiser`
  const cell = 'padding:7px 10px 7px 0;border-top:1px solid #d5d9d0;font-size:15px;text-align:left'
  const title = `${sheet.teamName} has registered`
  return {
    to,
    replyTo: captain.email,
    subject: `New team: ${sheet.teamName} (${reference})`,
    text: `${title}\n\n${rowsText(rows)}\n\nSquad\n${squad
      .map((player) => `${player.position}: ${player.name}${player.number && ` (${player.number})`}`)
      .join('\n')}\n\nWhen their payment arrives, mark the team as paid: ${link}`,
    html: page(
      settings,
      title,
      `${rowsHtml(rows)}<h2 style="font-size:18px;margin:24px 0 6px">Squad</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><th style="${cell};color:#5a6152;font-weight:normal">Position</th><th style="${cell};color:#5a6152;font-weight:normal">Player</th><th style="${cell};color:#5a6152;font-weight:normal">Number</th></tr>${squad
        .map(
          (player) =>
            `<tr><td style="${cell}">${escape(player.position)}</td><td style="${cell};font-weight:bold">${escape(player.name)}</td><td style="${cell}">${escape(player.number)}</td></tr>`,
        )
        .join('')}</table>${button('Open the organiser area', link)}`,
    ),
  }
}

export function captainMail(team: Registration, settings: Settings, origin: string): Mail {
  const link = `${origin}/entry/${team.key}`
  const amount = team.amountDue === null ? '' : money(team.amountDue)
  const name = team.sheet.teamName
  const intro = `Hi ${firstName(team.captain.name)}, ${name} is registered for the ${settings.name}. Your place is confirmed once your entry fee arrives.`
  const ready = canPay(settings)
  const { byPayId, byBank } = waysToPay(settings)
  const rows: Row[] = [
    ...(byPayId ? [['PayID', settings.payId] as Row] : []),
    ...(byBank ? [['BSB', settings.bsb] as Row, ['Account number', settings.accountNumber] as Row] : []),
    ...(ready && settings.payIdName ? [['Account name', settings.payIdName] as Row] : []),
    ...(amount ? [['Amount', amount] as Row] : []),
    ['Reference', team.reference],
  ]
  const check = ready
    ? [
        byPayId && byBank && 'Pay the PayID or the bank account, not both.',
        settings.payIdName && `Before you send, check that your bank shows the name ${settings.payIdName}.`,
        'Add the reference so we can match your payment.',
      ]
        .filter(Boolean)
        .join(' ')
    : 'The organisers will send you the payment details shortly.'
  const event = when(settings)
  return {
    to: [team.captain.email],
    // No mention of money here. From a new sender, filters and people both take that for a scam.
    subject: `${name} is registered for the ${settings.name}`,
    text: `${intro}\n\n${rowsText(rows)}\n\n${check}\n\nPayment details and your team sheet: ${link}\n\n${event}`,
    html: page(
      settings,
      amount && ready ? `Pay ${amount} to confirm your place` : `${name} is registered`,
      `${paragraph(intro)}${rowsHtml(rows)}${paragraph(check)}${button('Open your entry', link)}<p style="margin:24px 0 0;color:#5a6152;font-size:14px">${escape(event)}</p>`,
    ),
  }
}

export function confirmedMail(team: Registration, settings: Settings, origin: string): Mail {
  const name = team.sheet.teamName
  const title = `${name} is in`
  const intro = `Hi ${firstName(team.captain.name)}, your payment has arrived and ${name} is confirmed for the ${settings.name}.`
  const event = when(settings)
  const link = `${origin}/entry/${team.key}`
  return {
    to: [team.captain.email],
    subject: `${name} is confirmed for the ${settings.name}`,
    text: `${intro}\n\n${event}\n\nChange your team sheet: ${link}`,
    html: page(settings, title, `${paragraph(intro)}${paragraph(event)}${button('Open your entry', link)}`),
  }
}

export function testMail(settings: Settings, to: string[]): Mail {
  const text = 'Email alerts are working. You will get a message here each time a team registers.'
  return { to, subject: `Test from the ${settings.name} site`, text, html: page(settings, 'Email is working', paragraph(text)) }
}
