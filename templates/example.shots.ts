import { presets } from '../camera'
import type { ShotPlan } from '../types'

/**
 * Example shot list (not part of the kit: install.mjs doesn't copy it). Copy it to
 * `<kit folder>/showcases/<id>.shots.ts` and register it in `showcases/index.ts`.
 *
 * - `style`: a preset, then any override. Levels are in camera.ts → LEVELS.
 *     tilt: ['dramatic', 0.8]   "dramatic, but a bit less"
 *     zoom: ['close', 0.85]     "zoom in, but not too far"
 *     start: 'bottom-left'      "start bottom left"
 * - `tour`: the targets to visit. With order 'auto' the camera sorts them by `start` and `path`;
 *   with 'as-written' it keeps this order (use it for timelines such as a hero).
 * - `wait`: 'story' (the card's ShowcaseSlot reports storyDone), { moment: 'name' }, or { duration: ms }.
 */
export const plan: ShotPlan = {
  style: { ...presets.showcase, start: 'top-left' },
  order: 'auto',
  tour: [
    { target: 'basic', wait: 'story', estimate: 3500 },
    { target: 'pro', wait: 'story', estimate: 4000 },
    { target: 'team', wait: 'story', estimate: 3000, adjust: { zoom: 0.9 } },
  ],
}
