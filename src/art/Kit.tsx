import { useId } from 'react'
import type { Kit as KitColours, KitPattern } from '../../shared/types'

const BODY =
  'M37.5 7.5C42 13.5 58 13.5 62.5 7.5L79 12.5C86.5 15.5 92 22.5 98 37L83 45.5 75.5 35.5V91.5C60 95 40 95 24.5 91.5V35.5L17 45.5 2 37C8 22.5 13.5 15.5 21 12.5Z'
const COLLAR = 'M37.5 7.5C42 13.5 58 13.5 62.5 7.5L66.4 8.7C60.5 18.5 39.5 18.5 33.6 8.7Z'
const CUFFS = 'M98 37 83 45.5 80.2 41.8 95.6 32.4ZM2 37 17 45.5 19.8 41.8 4.4 32.4Z'
const SHADE = 'M100 0V100H40C61 88 68 66 66 45 64.6 30 66 14 72 0Z'

const PATTERNS: Record<KitPattern, string> = {
  plain: '',
  stripes: 'M29 0H36.5V100H29ZM46.2 0H53.8V100H46.2ZM63.5 0H71V100H63.5ZM11 0H18.5V60H11ZM81.5 0H89V60H81.5Z',
  hoops: 'M0 24H100V34H0ZM0 45H100V55H0ZM0 66H100V76H0ZM0 87H100V97H0Z',
  halves: 'M50 0H100V100H50Z',
  sash: 'M66 0H88L34 100H12Z',
}

function luminance(colour: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(colour.slice(i, i + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const isLight = (colour: string) => luminance(colour) > 0.36

interface Props {
  kit: KitColours
  number?: number | string | null
  /** Small shirts skip the halftone, which would turn to mush. */
  small?: boolean
  className?: string
}

export function Kit({ kit, number, small = false, className }: Props) {
  const id = useId()
  const pattern = PATTERNS[kit.pattern]
  const light = isLight(kit.base)
  const text = light ? '#14160f' : '#ffffff'
  const edge = light ? '#ffffff' : '#14160f'
  return (
    <svg viewBox="0 0 100 98" className={className ? `kit ${className}` : 'kit'} aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}>
          <path d={BODY} />
        </clipPath>
        {!small && (
          <pattern id={`${id}d`} width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <circle cx="1.7" cy="1.7" r="1.02" fill={light ? '#2c3f86' : '#05070d'} />
          </pattern>
        )}
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="100" height="98" fill={kit.base} />
        {pattern && <path d={pattern} fill={kit.trim} />}
        <path d={CUFFS} fill={kit.trim} />
        <path d={SHADE} fill={small ? '#05070d' : `url(#${id}d)`} opacity={small ? 0.16 : light ? 0.62 : 0.42} />
        <path d={COLLAR} fill={kit.trim} />
      </g>
      <path d={BODY} fill="none" stroke="#14160f" strokeOpacity={small ? 0.55 : 0.28} strokeWidth={small ? 2.4 : 1} strokeLinejoin="round" />
      {number != null && number !== '' && (
        <text
          x="49"
          y="68"
          textAnchor="middle"
          fontFamily="var(--display)"
          fontWeight="900"
          fontSize="43"
          fill={text}
          stroke={edge}
          strokeWidth={kit.pattern === 'plain' ? 0 : 4}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {number}
        </text>
      )}
    </svg>
  )
}

/** An empty place: just the outline of a shirt. */
export function OpenKit({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 98" className={className ? `kit ${className}` : 'kit'} aria-hidden="true">
      <path d={BODY} fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="8 6" strokeLinejoin="round" />
    </svg>
  )
}
