import { presets } from '../camera'
import type { ShotPlan } from '../types'

/**
 * Trailer on the dark grid: a hard cut every 2.2s, then the whole section. `lead` starts a card's story
 * before its cut, so its best moment lands on camera (the render log prints when each signal came).
 */
export const featuresTrailer: ShotPlan = {
  style: { ...presets.trailer },
  tour: [
    // The focus moves from the chart down to its title, once most bars are up.
    { target: 'insights', wait: 'story', focus: { from: [0.55, 0.3], to: [0.4, 0.72], start: 1000, end: 1700 } },
    { target: 'tasks', wait: 'story', lead: 200, focus: { from: [0.3, 0.12], to: [0.3, 0.48], start: 200, end: 1800 } },
    { target: 'sync', wait: 'story', lead: 600, focus: [0.5, 0.32] },
  ],
  // The cards finish on camera and stay finished: later, their loops would start over before the end.
  trailer: { closeLead: 100 },
}

/** Trailer on the light hero. One timeline, so `lead` picks the moment of it each shot opens on. */
export const heroTrailer: ShotPlan = {
  style: { ...presets.trailer },
  order: 'as-written',
  tour: [
    { target: 'headline', wait: { moment: 'headline-in' }, adjust: { zoom: 0.8 }, focus: { from: [0.4, 0.25], to: [0.4, 0.75], start: 500, end: 1300 } },
    { target: 'illustration', wait: { moment: 'illustration-done' }, lead: 2000, adjust: { zoom: 0.8 }, focus: { from: [0.3, 0.3], to: [0.75, 0.45], start: 600, end: 1700 } },
    { target: 'cta', lead: 3900, adjust: { zoom: 0.55 } },
  ],
  trailer: { closeLead: 5000 },
}
