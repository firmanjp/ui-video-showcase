import { FRAME } from '../camera'
import type { Point, Projection } from './camera'

/* ------------------------------------------------------------------------------------------------
 * The Trailer lens. Everything as far from the camera as the focus point is a straight line across
 * the tilted section. That line is sharp; blur grows with the distance to it on screen, on both
 * sides. For a flat section that is what a real lens does.
 * ---------------------------------------------------------------------------------------------- */

export type Lens = {
  /** Blur at its strongest, output px. */
  blur: number
  /** Light sections: how much white is over what's fully blurred, 0 to 1. */
  fade: number
  /** 1: blur grows evenly. More: it starts more gently. */
  growth: number
  /** Up to this far from the line everything is sharp, output px. */
  sharp: number
  /** From there until the full blur, output px. */
  reach: number
}

/** From 0 to 1, starting and ending gently. */
export const smooth = (t: number) => {
  const p = Math.max(0, Math.min(1, t))
  return p * p * (3 - 2 * p)
}

/** The sharp line in the frame: a point on it and the direction straight away from it. Null when nothing is tilted. */
function lineOf(point: Point, { slope, project }: Projection) {
  const steepness = Math.hypot(...slope)
  if (steepness < 1e-9) return null
  const on = project(point)
  const other = project([point[0] - slope[1] / steepness, point[1] + slope[0] / steepness])
  const [x, y] = [other[0] - on[0], other[1] - on[1]]
  const length = Math.hypot(x, y)
  return { on, away: [-y / length, x / length] as Point, uphill: [slope[0] / steepness, slope[1] / steepness] as Point }
}

const angleOf = ([x, y]: Point) => ((Math.atan2(x, -y) * 180) / Math.PI).toFixed(3)

/**
 * The blur is this many layers over the frame, each blurring what's under it a little more. They start
 * one after the other going away from the line, each fading in until the next starts: no visible step.
 * They are exactly as large as the frame: a larger one would blur in what's outside it, as a dark rim.
 */
export const LAYERS = 7

/** What each layer adds: blurs on top of each other add up by their squares. */
export const layerBlurs = ({ blur }: Lens) => Array.from({ length: LAYERS }, (_, i) => (blur / LAYERS) * Math.sqrt(2 * i + 1))

/** The layers' masks for this moment, or null when nothing is tilted (then everything is in focus). */
export function layerMasks(point: Point, projection: Projection, { sharp, reach, growth }: Lens) {
  const line = lineOf(point, projection)
  if (!line) return null
  const { stop, angle } = screenGradient(line)
  const edge = (i: number) => sharp + reach * (i / LAYERS) ** (1 / growth)
  return Array.from({ length: LAYERS }, (_, i) => {
    const [start, full] = [edge(i), edge(i + 1)]
    return `linear-gradient(${angle}deg, #000 ${stop(-full)}, transparent ${stop(-start)}, transparent ${stop(start)}, #000 ${stop(full)})`
  })
}

function screenGradient({ on, away }: { on: Point; away: Point }) {
  const middle = (on[0] - FRAME.width / 2) * away[0] + (on[1] - FRAME.height / 2) * away[1]
  return { angle: angleOf(away), stop: (distance: number) => `calc(50% + ${(middle + distance).toFixed(2)}px)` }
}

const white = (strength: number) => `rgb(255 255 255 / ${strength.toFixed(4)})`
const strengthAt = (distance: number, { sharp, reach, growth }: Lens) => Math.max(0, Math.min(1, (distance - sharp) / reach)) ** growth

/** The fade toward white over the whole frame, for a scene background that continues the section's own. */
export function frameFade(point: Point, projection: Projection, lens: Lens) {
  const line = lineOf(point, projection)
  if (!line || lens.fade <= 0) return 'none'
  const { stop, angle } = screenGradient(line)
  const STEPS = 12
  const side = Array.from({ length: STEPS + 1 }, (_, i) => lens.sharp + (lens.reach * i) / STEPS)
  const colour = (distance: number) => white(lens.fade * strengthAt(distance, lens))
  const stops = [...[...side].reverse().map((d) => `${colour(d)} ${stop(-d)}`), ...side.map((d) => `${colour(d)} ${stop(d)}`)]
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`
}

/** The same fade as a picture on the section itself, so a different scene background around it doesn't get it. */
export function sectionFade(point: Point, projection: Projection, lens: Lens, size: { width: number; height: number }) {
  const line = lineOf(point, projection)
  if (!line || lens.fade <= 0) return 'none'
  const { on, away, uphill } = line
  const middle = (point[0] - size.width / 2) * uphill[0] + (point[1] - size.height / 2) * uphill[1]
  const far = Math.hypot(size.width, size.height)
  const STEPS = 60
  const stops = Array.from({ length: 2 * STEPS + 1 }, (_, i) => {
    // Closer together near the line, where it changes.
    const share = i / STEPS - 1
    const distance = far * Math.sign(share) * share ** 2
    const at: Point = [point[0] + uphill[0] * distance, point[1] + uphill[1] * distance]
    let strength = 1
    if (projection.depth(at) > 0.01) {
      const seen = projection.project(at)
      strength = strengthAt(Math.abs((seen[0] - on[0]) * away[0] + (seen[1] - on[1]) * away[1]), lens)
    }
    return `${white(lens.fade * strength)} calc(50% + ${(middle + distance).toFixed(2)}px)`
  })
  return `linear-gradient(${angleOf(uphill)}deg, ${stops.join(', ')})`
}
