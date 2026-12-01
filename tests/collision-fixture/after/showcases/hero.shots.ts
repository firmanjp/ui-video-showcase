import { presets } from '../camera'
import type { ShotPlan } from '../types'

/** Showcase style, flat opening (the header fades in), then the node row, then the badge. */
export const plan: ShotPlan = {
  style: { ...presets.showcase },
  order: 'as-written',
  tour: [
    { target: 'nodes', wait: { moment: 'nodes-lit' }, estimate: 2700 },
    { target: 'badge', wait: { moment: 'badge-in' }, estimate: 1500 },
  ],
}
