/**
 * A football drawn from its real geometry: the 12 black panels sit on the
 * corners of an icosahedron. Screen axes: x right, y down, z towards you.
 */
type Vec = [number, number, number]
export type Matrix = [Vec, Vec, Vec]

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const unit = (a: Vec): Vec => scale(a, 1 / Math.hypot(...a))
const apply = (m: Matrix, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
const transpose = (m: Matrix): Matrix => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
]
const multiply = (a: Matrix, b: Matrix): Matrix => {
  const columns = transpose(b)
  return a.map((row) => columns.map((column) => dot(row, column))) as Matrix
}

const PHI = (1 + Math.sqrt(5)) / 2
const CENTRES: Vec[] = [-1, 1].flatMap((a) =>
  [-PHI, PHI].flatMap((b): Vec[] => [unit([0, a, b]), unit([a, b, 0]), unit([b, 0, a])]),
)

/** Outline of each panel on the unit sphere, with each edge split so it curves. */
const PANELS: Vec[][] = CENTRES.map((centre) => {
  const near = CENTRES.filter((other) => other !== centre && dot(centre, other) > 0.4)
  const across = unit(cross(centre, near[0]!))
  const along = cross(across, centre)
  const angle = (v: Vec) => Math.atan2(dot(v, across), dot(v, along))
  const corners = near.sort((a, b) => angle(a) - angle(b)).map((other) => unit(add(scale(centre, 2), other)))
  return corners.flatMap((corner, i) => {
    const next = corners[(i + 1) % corners.length]!
    return [0, 0.25, 0.5, 0.75].map((t) => unit(add(scale(corner, 1 - t), scale(next, t))))
  })
})

/** The way the ball faces on the event poster: one panel just above centre, pointing up. */
const POSTER: Matrix = (() => {
  const frame = (forward: Vec, hint: Vec): Matrix => {
    const up = unit(add(hint, scale(forward, -dot(hint, forward))))
    return [forward, up, cross(forward, up)]
  }
  const from = frame(CENTRES[0]!, PANELS[0]![0]!)
  const to = frame(unit([0.02, -0.27, 0.963]), [0, -1, 0])
  return multiply(transpose(to), from)
})()

/** The ball after rolling `distance` (in radii) towards the top right. */
export function rolled(distance: number): Matrix {
  const [mx, my] = [Math.SQRT1_2, -Math.SQRT1_2]
  const [ax, ay] = [-my, mx]
  const [c, s] = [Math.cos(distance), Math.sin(distance)]
  const spin: Matrix = [
    [c + ax * ax * (1 - c), ax * ay * (1 - c), ay * s],
    [ax * ay * (1 - c), c + ay * ay * (1 - c), -ax * s],
    [-ay * s, ax * s, c],
  ]
  return multiply(spin, POSTER)
}

/** One SVG path per panel for a ball of radius 100, or "" when it faces away. */
export function panelPaths(turn: Matrix): string[] {
  return PANELS.map((panel) => {
    const points = panel.map((point) => apply(turn, point))
    if (!points.some((point) => point[2] > 0.12)) return ''
    return `M${points
      .map(([x, y, z]) => {
        // Points just over the horizon slide back to the edge of the ball.
        const k = z < 0 ? 100 / Math.hypot(x, y) : 100
        return `${(x * k).toFixed(1)} ${(y * k).toFixed(1)}`
      })
      .join('L')}Z`
  })
}
