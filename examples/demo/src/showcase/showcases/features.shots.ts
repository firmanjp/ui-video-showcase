import { presets } from '../camera'
import type { ShotPlan, TourStep } from '../types'

/** The three cards; the camera orders them by `start` and `path`. Estimates from the render log. */
const tour: TourStep[] = [
  { target: 'insights', wait: 'story', estimate: 1900 },
  { target: 'tasks', wait: 'story', estimate: 2100 },
  { target: 'sync', wait: 'story', estimate: 2200 },
]

/** Elegant: flat open, slow glides from the left, a gentle tilt, soft focus. */
export const elegant: ShotPlan = {
  style: { ...presets.elegant },
  tour,
}

/** Bold: straight into the right-hand card, steep tilt, quick moves, strong focus, then a flat pull-back. */
export const bold: ShotPlan = {
  style: { ...presets.bold },
  tour,
}
