import { createContext, useContext } from 'react'

/** Stage only (`?stage=…`): what the stage tells the section. Null on the real website. */
export type StageRuntime = {
  /** Slots that play: every one (`all`), or only the one the camera is on. */
  playing: 'all' | string | null
  /** Remount counter per slot id: a new value remounts the slot, restarting that card. */
  epochs: Record<string, number>
  cards: Record<string, { startAt?: string }>
  /** A slot's story is complete: the camera holds a beat, then moves on. */
  storyDone: (slotId: string) => void
  /** A named moment in a timeline happened (e.g. 'headline-in'). */
  moment: (name: string) => void
  /** Runs `read` with the camera off (the section untransformed), for getBoundingClientRect reads. */
  flat: <T>(read: () => T) => T
}

export const StageRuntimeContext = createContext<StageRuntime | null>(null)

/** The stage's signals, as one stable object (it never changes during a stage's life). */
export type StageApi = Pick<StageRuntime, 'storyDone' | 'moment' | 'flat'>

export const StageApiContext = createContext<StageApi | null>(null)

/** What one card (inside a StageSlot) sees. Null on the website. */
export type StageCard = { startAt?: string; storyDone: () => void; moment: (name: string) => void; flat: StageRuntime['flat'] }

export const StageCardContext = createContext<StageCard | null>(null)

/** Whether this slot plays (the stage's playMode). Null outside a slot. */
export const StageActiveContext = createContext<boolean | null>(null)

/**
 * For cards inside a StageSlot: null on the website (no change there). On the stage: report the end of
 * the card's story with `storyDone()`, and read stage-only start options (`startAt`).
 */
export function useStageCard() {
  return useContext(StageCardContext)
}

/**
 * Anywhere in a staged section: `moment(name)` for timelines (heroes), `storyDone(slotId)`, `flat`.
 * Null on the website. Stable: safe in effect dependencies (it never restarts a timeline).
 */
export function useStage() {
  return useContext(StageApiContext)
}

/**
 * For the section's own play gate (hover / in view). Null on the website: keep the normal gate.
 * On the stage: true or false, the stage decides (inside a slot: its playMode; elsewhere: always true).
 */
export function useStagePlaying(): boolean | null {
  const runtime = useContext(StageRuntimeContext)
  const slot = useContext(StageActiveContext)
  if (!runtime) return null
  return slot ?? true
}

/**
 * For code that measures with getBoundingClientRect: on the stage the camera's 3D transform is on every
 * rect, so read with the camera off. On the website (`stage` null) this just runs `read`.
 */
export function readFlat<T>(stage: { flat: StageRuntime['flat'] } | null, read: () => T): T {
  return stage ? stage.flat(read) : read()
}
