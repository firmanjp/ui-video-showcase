import { createContext, useContext } from 'react'

/** Which mount of the section (and of a slot's card) a signal comes from. */
export type MountId = { run: number; epoch?: number }

/** Showcase only (`?showcase=…`): what the showcase tells the section. Null on the real website. */
export type ShowcaseRuntime = {
  /** Mount counter of the whole section: a new value remounts it (every run starts from idle). */
  run: number
  /** Slots that play: every one (`all`), or only the one the camera is on. */
  playing: 'all' | string | null
  /** Remount counter per slot id: a new value remounts the slot, restarting that card. */
  epochs: Record<string, number>
  cards: Record<string, { startAt?: string }>
  /** A slot's story is complete. Ignored when `from` is a mount that has since been replaced. */
  storyDone: (slotId: string, from: MountId) => void
  /** A named moment in a timeline happened. Ignored when `from` is a stale mount. */
  moment: (name: string, from: MountId) => void
  /** Runs `read` with the camera off (the section untransformed), for getBoundingClientRect reads. */
  flat: <T>(read: () => T) => T
}

export const ShowcaseRuntimeContext = createContext<ShowcaseRuntime | null>(null)

/**
 * What the whole section sees through useShowcase(). Null on the website.
 * One object per mount of the section: signals from an earlier mount (the section mounts once before
 * the showcase starts, and again at every start) are ignored.
 */
export type ShowcaseApi = {
  /** A slot's story is done (cards inside a ShowcaseSlot use useShowcaseCard().storyDone() instead). */
  storyDone: (slotId: string) => void
  /** A named moment in the section's timeline happened (heroes): `moment('headline-in')`. */
  moment: (name: string) => void
  /** Runs `read` with the camera off, for getBoundingClientRect reads (see readFlat). */
  flat: <T>(read: () => T) => T
  /**
   * When the camera lands on the first tour step, ms after the showcase starts (opening + glide; 0 when
   * it opens straight on the detail). From the plan, so it is known when the section mounts.
   */
  arrival: number
  /**
   * How long the section's own timeline should wait before it starts, ms: the showcase's
   * `section.delay` (a number, or 'arrival' for `arrival`). 0 when not set.
   */
  delay: number
  /** The showcase's `section.startAt`: a showcase-only starting point the section can read. */
  startAt?: string
}

export const ShowcaseApiContext = createContext<ShowcaseApi | null>(null)

/** What one card (inside a ShowcaseSlot) sees. Null on the website. */
export type ShowcaseCard = {
  startAt?: string
  storyDone: () => void
  moment: (name: string) => void
  flat: ShowcaseRuntime['flat']
}

export const ShowcaseCardContext = createContext<ShowcaseCard | null>(null)

/** Whether this slot plays (the showcase's playMode). Null outside a slot. */
export const ShowcaseActiveContext = createContext<boolean | null>(null)

/**
 * For cards inside a ShowcaseSlot: null on the website (no change there). On the showcase: report the
 * end of the card's story with `storyDone()`, and read showcase-only start options (`startAt`).
 */
export function useShowcaseCard() {
  return useContext(ShowcaseCardContext)
}

/**
 * Anywhere in a filmed section: `moment(name)` for timelines (heroes), `storyDone(slotId)`, `flat`,
 * and the section's showcase-only settings (`delay`, `arrival`, `startAt`). Null on the website.
 * Changes only when the section remounts, so it is safe in effect dependencies.
 */
export function useShowcase() {
  return useContext(ShowcaseApiContext)
}

/**
 * For the section's own play gate (hover / in view). Null on the website: keep the normal gate.
 * On the showcase: true or false, the showcase decides (inside a slot: its playMode; elsewhere: always
 * true). For gates built on IntersectionObserver, see observeInView / useShowcaseInView.
 */
export function useShowcasePlaying(): boolean | null {
  const runtime = useContext(ShowcaseRuntimeContext)
  const slot = useContext(ShowcaseActiveContext)
  if (!runtime) return null
  return slot ?? true
}

/**
 * For code that measures with getBoundingClientRect: on the showcase the camera's 3D transform is on
 * every rect, so read with the camera off. On the website (`showcase` null) this just runs `read`.
 */
export function readFlat<T>(showcase: { flat: ShowcaseRuntime['flat'] } | null, read: () => T): T {
  return showcase ? showcase.flat(read) : read()
}
