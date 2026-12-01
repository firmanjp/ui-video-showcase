import type { ShowcaseConfig } from './types'

/**
 * Registers showcases by id. Pass one object, or several (e.g. one per file): an id used twice stops
 * with an error naming it, instead of one entry silently replacing the other.
 */
export function defineShowcases(...groups: Record<string, ShowcaseConfig>[]): Record<string, ShowcaseConfig> {
  const all: Record<string, ShowcaseConfig> = {}
  for (const group of groups) {
    for (const [id, showcase] of Object.entries(group)) {
      if (Object.hasOwn(all, id)) {
        throw new Error(`Showcase id "${id}" is defined twice. Every showcase needs its own id (showcases/index.ts).`)
      }
      all[id] = showcase
    }
  }
  return all
}
