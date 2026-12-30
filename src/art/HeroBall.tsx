import { useEffect, useId, useRef } from 'react'
import { panelPaths, rolled } from './ball'

const START = -9
const ROLL_MS = 1500
const AT_REST = panelPaths(rolled(0))
const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The poster's ball, line and blue disc. On load the ball rolls up the line and
 * stops where it sits on the poster. Scrolling nudges it further along.
 */
export function HeroBall() {
  const id = useId()
  const moving = useRef<SVGGElement>(null)
  const discs = useRef<(SVGCircleElement | null)[]>([])
  const panels = useRef<(SVGPathElement | null)[]>([])

  useEffect(() => {
    if (prefersStill()) return
    let frame = 0
    let began = 0
    let intro = 0
    const draw = (now: number) => {
      frame = 0
      began ||= now
      const t = Math.min(1, (now - began) / ROLL_MS)
      intro = START * (1 - t) ** 3
      const distance = intro + Math.min(1.4, window.scrollY / 460)
      const step = distance * 100 * Math.SQRT1_2
      const move = `translate(${step.toFixed(1)} ${(-step).toFixed(1)})`
      moving.current?.setAttribute('transform', move)
      // The disc prints itself beside the ball as it comes to rest.
      const settled = Math.max(0, (t - 0.55) / 0.45)
      const offset = 62 * (1 - (1 - settled) ** 3)
      for (const disc of discs.current) {
        disc?.setAttribute('transform', `translate(${(step + offset).toFixed(1)} ${(offset - step).toFixed(1)})`)
      }
      panelPaths(rolled(distance)).forEach((path, i) => panels.current[i]?.setAttribute('d', path))
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    const request = () => {
      if (!frame && window.scrollY < window.innerHeight * 1.2) frame = requestAnimationFrame(draw)
    }
    request()
    addEventListener('scroll', request, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', request)
    }
  }, [])

  const disc = (index: number, fill: string) => (
    <circle
      ref={(node) => {
        discs.current[index] = node
      }}
      r="100"
      transform="translate(62 62)"
      fill={fill}
    />
  )

  return (
    <svg className="hero-ball" viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <pattern id={`${id}dots`} width="3.3" height="3.3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3.3" height="3.3" fill="#e9eef7" />
          <circle cx="1.65" cy="1.65" r="1.02" fill="#2c3f86" />
        </pattern>
        <clipPath id={`${id}line`}>
          <rect x="-4000" y="41" width="8000" height="62" transform="rotate(-45)" />
        </clipPath>
        <clipPath id={`${id}ball`}>
          <circle r="100" />
        </clipPath>
      </defs>
      <rect x="-4000" y="41" width="8000" height="62" transform="rotate(-45)" fill="var(--paper)" />
      {disc(0, 'var(--deep)')}
      <g clipPath={`url(#${id}line)`}>{disc(1, 'var(--blue)')}</g>
      <g ref={moving}>
        <circle r="100" fill={`url(#${id}dots)`} />
        <g clipPath={`url(#${id}ball)`}>
          <circle cx="-36" cy="-37" r="92" fill="var(--paper)" />
          <g fill="var(--ink)" stroke="var(--ink)" strokeWidth="2.4" strokeLinejoin="round">
            {AT_REST.map((path, i) => (
              <path
                key={i}
                ref={(node) => {
                  panels.current[i] = node
                }}
                d={path}
              />
            ))}
          </g>
        </g>
        <circle r="99.4" fill="none" stroke="var(--paper)" strokeWidth="1.2" />
      </g>
    </svg>
  )
}
