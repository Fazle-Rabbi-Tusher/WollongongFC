import type { Kit, KitPattern } from '../../shared/types'

export const COLOURS: { name: string; value: string }[] = [
  { name: 'White', value: '#f4f5f1' },
  { name: 'Black', value: '#17181a' },
  { name: 'Red', value: '#d3222a' },
  { name: 'Maroon', value: '#74152a' },
  { name: 'Orange', value: '#f0701e' },
  { name: 'Yellow', value: '#f8cb1c' },
  { name: 'Green', value: '#128a4a' },
  { name: 'Sky blue', value: '#74bdee' },
  { name: 'Royal blue', value: '#2553d6' },
  { name: 'Navy', value: '#152450' },
  { name: 'Purple', value: '#5d2c96' },
  { name: 'Pink', value: '#f07fb0' },
]

export const PATTERN_NAMES: Record<KitPattern, string> = {
  plain: 'Plain',
  stripes: 'Stripes',
  hoops: 'Hoops',
  halves: 'Halves',
  sash: 'Sash',
}

/** The tournament's own shirt, used wherever no team is involved. */
export const HOUSE_KIT: Kit = { base: '#f4f5f1', trim: '#17181a', pattern: 'plain' }
export const HOUSE_KEEPER: Kit = { base: '#3b5bcf', trim: '#17181a', pattern: 'plain' }

/** Goalkeepers wear a colour that stands apart from their team's shirt. */
export function keeperKit(kit: Kit): Kit {
  const warm = ['#f8cb1c', '#f0701e', '#f4f5f1'].includes(kit.base)
  const base = warm ? '#2553d6' : '#f8cb1c'
  return { base, trim: '#17181a', pattern: 'plain' }
}
