import { FORMATIONS, LINE_NAMES } from '../../shared/formations'
import type { Registration } from '../../shared/types'

const STATUS = { pending: 'Waiting for payment', confirmed: 'Paid', withdrawn: 'Withdrawn' }

/** Spreadsheets run cells that start with these as formulas, so they get a leading quote mark. */
const safe = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value)
const cell = (value: string | number | null) => `"${safe(String(value ?? '')).replace(/"/g, '""')}"`

/** One line per player, with the team and captain repeated, so it sorts and filters well. */
export function squadsCsv(teams: Registration[]): string {
  const head = ['Team', 'Status', 'Reference', 'Amount due', 'Captain', 'Captain mobile', 'Captain email', 'Group', 'Position', 'Player', 'Number', 'Registered', 'Note']
  const lines = teams.flatMap((team) => {
    const { sheet, captain } = team
    const players = [
      ...sheet.starters.flatMap((player, i) => (player ? [{ ...player, position: FORMATIONS[sheet.formation].spots[i]!.name }] : [])),
      ...sheet.subs.map((player) => ({ ...player, position: `Sub (${LINE_NAMES[player.line].toLowerCase()})` })),
    ]
    return (players.length ? players : [{ name: '', number: null, position: '' }]).map((player) => [
      sheet.teamName,
      STATUS[team.status],
      team.reference,
      team.amountDue,
      captain.name,
      captain.mobile,
      captain.email,
      team.group,
      player.position,
      player.name,
      player.number,
      registeredAt(team.createdAt),
      team.note,
    ])
  })
  return [head, ...lines].map((line) => line.map(cell).join(',')).join('\r\n')
}

export const registeredAt = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Sydney',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))

export function download(name: string, text: string) {
  // The mark at the start tells Excel the file is UTF-8, so accented names survive.
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
