import { presets } from '../camera'
import type { ShotPlan } from '../types'

/**
 * Hero: one timeline, so the tour keeps the order it is written in and waits for its moments.
 * Showcase, but straight into the headline (the timeline starts at once) with a subtle tilt.
 */
export const hero: ShotPlan = {
  style: { ...presets.showcase, open: 'detail', tilt: 'subtle', start: 'left' },
  order: 'as-written',
  tour: [
    { target: 'headline', wait: { moment: 'headline-in' }, estimate: 1300, adjust: { zoom: 0.9 } },
    { target: 'illustration', wait: { moment: 'illustration-done' }, estimate: 2000 },
    { target: 'cta', wait: { duration: 1600 }, adjust: { zoom: 0.7 } },
  ],
}
