/** Three under the toes and two under the heel, clear of the red bar. */
const STUDS = [21, 31, 41, 70, 79]

/** A "no studs" sign, like the ones at the gate of a ground. */
export function NoStuds() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="#fff" />
      <g transform="rotate(-20 50 50) translate(3.5 3.5) scale(.93)">
        <g fill="#14160f">
          <path d="M53.5 21.5C50 32 40 40.5 27 44.5 18 47.3 12.5 51 12.5 56.5Q12.5 61 17 61H82.5Q86.5 61 86.5 57C86.5 50 81.5 43 83.5 27.5L78.5 25.5C76.5 30.5 72.5 32.5 68 31.5 63 30.5 59.5 27 58.5 20.5Z" />
          {STUDS.map((x) => (
            <path key={x} d={`M${x - 3.7} 60H${x + 3.7}L${x + 2.3} 69.5Q${x} 70.6 ${x - 2.3} 69.5Z`} />
          ))}
        </g>
        <path
          d="M13.5 55.8H85.5M69 55.5C69 47 73.5 41.5 82 40.5M51 30 57 36M53.5 25 60 31.5"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
      <path d="M20 20 80 80" stroke="#fff" strokeWidth="10.9" />
      <g fill="none" stroke="#d3222a">
        <path d="M18 18 82 82" strokeWidth="7.5" />
        <circle cx="50" cy="50" r="43.25" strokeWidth="8.5" />
      </g>
    </svg>
  )
}
