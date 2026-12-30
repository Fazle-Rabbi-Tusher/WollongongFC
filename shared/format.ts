const ZONE = 'Australia/Sydney'

/** Today's date in Wollongong as "YYYY-MM-DD", whatever the device clock's zone. */
export function sydneyDate(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export const isDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
}

export const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

type DateStyle = 'full' | 'long' | 'day' | 'short'

/** Formats a calendar date with no time zone shifts. */
export function formatDate(value: string, style: DateStyle = 'full'): string {
  if (!isDate(value)) return ''
  const options: Record<DateStyle, Intl.DateTimeFormatOptions> = {
    full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    long: { day: 'numeric', month: 'long', year: 'numeric' },
    day: { day: 'numeric', month: 'long' },
    short: { weekday: 'short', day: 'numeric', month: 'short' },
  }
  return new Intl.DateTimeFormat('en-AU', { ...options[style], timeZone: 'UTC' })
    .format(new Date(`${value}T00:00:00Z`))
    .replace(',', '')
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

export function addDays(value: string, days: number): string {
  return new Date(Date.parse(`${value}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

/** "10:00" becomes "10am", "13:30" becomes "1:30pm". */
export function formatTime(value: string): string {
  if (!isTime(value)) return ''
  const [h, m] = value.split(':').map(Number) as [number, number]
  const hour = h % 12 || 12
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`
}

export function formatTimeRange(start: string, end: string): string {
  const [a, b] = [formatTime(start), formatTime(end)]
  return a && b ? `${a} to ${b}` : a || b
}

export function money(amount: number): string {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
