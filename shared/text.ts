/** Lists have a start number, or null for plain bullets. */
export type TextPart = { heading: string } | { text: string } | { items: string[]; start: number | null }

/** Reads what organisers type in Settings. "#" starts a heading, "-" or "1." a list item, and any other line is a paragraph. */
export function readText(value: string): TextPart[] {
  const parts: TextPart[] = []
  for (const line of value.split('\n').map((line) => line.trim()).filter(Boolean)) {
    const heading = line.match(/^#+\s*(.+)/)?.[1]
    const [item, number, text = ''] = line.match(/^(?:[-*•–]|(\d{1,2})[.)])\s+(.+)/) ?? []
    const last = parts.at(-1)
    if (heading) parts.push({ heading })
    else if (!item) parts.push({ text: line })
    else if (last && 'items' in last && (last.start === null) === (number === undefined)) last.items.push(text)
    else parts.push({ items: [text], start: number === undefined ? null : Number(number) })
  }
  return parts
}

export const bansStuds = (line: string) => /\bno\b[^.]*\bstud/i.test(line)

/** The organisers' own words against studded boots, if their game rules have any, and what else that rule says. */
export function studsRule(rules: string): { ban: string; more: string } | undefined {
  const rule = readText(rules)
    .flatMap((part) => ('items' in part ? part.items : 'text' in part ? part.text : part.heading))
    .find(bansStuds)
  if (!rule) return undefined
  const sentences = rule.replace(/([.!?])\s+/g, '$1\n').split('\n')
  const ban = sentences.find(bansStuds) ?? rule
  return { ban: ban.replace(/\.$/, ''), more: sentences.filter((sentence) => sentence !== ban).join(' ') }
}
