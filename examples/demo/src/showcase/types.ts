import type { ComponentType } from 'react'

/* ------------------------------------------------------------------------------------------------
 * Camera style: plain levels (numbers live in camera.ts → LEVELS). Every knob also takes
 * [level, factor] for "a bit more / a bit less", e.g. tilt: ['dramatic', 0.8].
 * ---------------------------------------------------------------------------------------------- */

export type ZoomLevel = 'wide' | 'medium' | 'close'
export type TiltLevel = 'subtle' | 'medium' | 'dramatic'
export type MovementLevel = 'calm' | 'normal' | 'snappy'
export type BlurLevel = 'off' | 'soft' | 'strong'

/** A level, or a level with a factor: ['dramatic', 0.8] = 20% less than dramatic. */
export type Level<L extends string> = L | readonly [L, number]

export type StartFrom =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'centre'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'

/** in-order: row by row, same direction. zig-zag: snake, each row turns back. single: one focus, no tour. */
export type PathKind = 'in-order' | 'zig-zag' | 'single'

/** flat: a flat full view of the section. detail: straight into (or out of) the first / last target. */
export type Ending = 'flat' | 'detail'

export type CameraStyle = {
  /** How much of the frame the target fills. A plain number is an exact zoom (1 = 1 CSS px per output px at 1920 wide). */
  zoom: Level<ZoomLevel> | number
  /** How far the plane is turned in 3D. Factor scales the angles. */
  tilt: Level<TiltLevel>
  /** Energy and speed of glides and holds. Factor is a speed multiplier (0.8 = 20% slower). */
  movement: Level<MovementLevel>
  /** Depth of field on everything but the focused target. Factor scales blur and dim/wash. */
  blur: Level<BlurLevel>
  start: StartFrom
  path: PathKind
  open: Ending
  close: Ending
}

/* ------------------------------------------------------------------------------------------------
 * Targets: anything the camera can look at, inside the section.
 * Coordinates are CSS px from the section's top-left, at the showcase's worldWidth.
 * ---------------------------------------------------------------------------------------------- */

export type Target =
  /** An element: the `index`th match of a CSS selector inside the section (default 0). */
  | { selector: string; index?: number }
  /** A box on the section. */
  | { region: { x: number; y: number; width: number; height: number } }
  /** A point on the section, framed as a box of width × height around it (default 480 × 320). */
  | { point: { x: number; y: number }; width?: number; height?: number }

/* ------------------------------------------------------------------------------------------------
 * When the camera moves on (see references/story-beats.md).
 * ---------------------------------------------------------------------------------------------- */

export type Wait =
  /** The card's ShowcaseSlot reports storyDone (the card restarts when the camera arrives). */
  | 'story'
  /** A named moment in the section's own timeline: useShowcase()?.moment(name). */
  | { moment: string }
  /** A fixed hold, in ms after the camera arrives. */
  | { duration: number }

export type TourStep = {
  /** Target id (from ShowcaseConfig.targets). */
  target: string
  /** Default: 'story' if the target has a ShowcaseSlot (ShowcaseConfig.slots), else { duration: 2500 }. */
  wait?: Wait
  /** For 'story': the ShowcaseSlot id to restart and listen to. Default: the target id. */
  slot?: string
  /** Rough time the story takes, in ms (for the length estimate and the slow drift). Default 3000. */
  estimate?: number
  /** Label in the console and the render log. Default: the target id. */
  name?: string
  /** Free-form tweaks for this step only, on top of the style. */
  adjust?: ShotAdjust
}

export type ShotAdjust = {
  /** Zoom multiplier (0.85 = 15% wider). */
  zoom?: number
  /** Degrees added to the angles. */
  rotateX?: number
  rotateY?: number
  rotateZ?: number
  /** Screen-space nudge, output px (+x right, +y down). */
  offsetX?: number
  offsetY?: number
}

/** A showcase's shot list: a style, the targets to visit, and optional free-form edits. */
export type ShotPlan = {
  /** Start from a preset and override any knob: { ...presets.elegant, start: 'bottom-left' }. */
  style: CameraStyle
  tour: TourStep[]
  /** auto: order the tour by `start` and `path`. as-written: keep the tour's order (timelines, heroes). */
  order?: 'auto' | 'as-written'
  /** Free-form adjustments to the open / close shots. */
  openAdjust?: ShotAdjust
  closeAdjust?: ShotAdjust
  /**
   * Seamless loop: the video ends on exactly the framing it opens with (replaces the closing shot), so
   * a looping video never jumps. The `web` render turns it on (`?loop=1`); `?loop=0` turns it off.
   */
  loop?: boolean
  /** Last word: edit the generated shots (any field) before they play. */
  edit?: (shots: Shot[]) => Shot[]
}

/* ------------------------------------------------------------------------------------------------
 * Resolved shots (generated from the plan once the section is measured).
 * ---------------------------------------------------------------------------------------------- */

export type Shot = {
  name: string
  target: string
  /** Glide in from the previous shot, ms (0 on the first shot). */
  move: number
  /** Planned length, ms, glide included. Waiting shots grow past it until their signal + hold. */
  duration: number
  /** Shortest a waiting shot may be, ms, glide included. */
  minDuration: number
  zoom: number
  rotateX: number
  rotateY: number
  rotateZ: number
  offsetX: number
  offsetY: number
  /** Depth of field on the target. */
  focus: boolean
  /** ShowcaseSlot id to restart the moment the camera arrives. */
  restart?: string
  /** Signal that ends the hold: `story:<slot>` or `moment:<name>`. */
  wait?: string
  /** Slow move over the hold, eased in and out. */
  drift: { zoom: number; x: number; y: number }
  /** The seamless loop's last shot (back on the opening framing). */
  loopBack?: boolean
}

/* ------------------------------------------------------------------------------------------------
 * One showcase = one section filmed one way. Every setting is per showcase: nothing is shared.
 * ---------------------------------------------------------------------------------------------- */

export type ShowcaseConfig = {
  /** The real section component, rendered as is. */
  Section: ComponentType
  /** Scene background behind the section (any CSS colour). */
  background: string
  /** dark: unfocused targets dim. light: they wash toward the background. */
  tone: 'dark' | 'light'
  /** Width the section is laid out at (its desktop layout), CSS px. */
  worldWidth: number
  /** Camera targets by id. `section` (the whole section) always exists. Check them with `&debug=1`. */
  targets: Record<string, Target>
  /** Target ids wrapped in a ShowcaseSlot (they can restart and report storyDone). */
  slots?: string[]
  plan: ShotPlan
  /** per-card: each unfocused element blurs on its own. layer: one blur over the frame with a sharp hole. Default per-card. */
  dofStyle?: 'per-card' | 'layer'
  /** per-card: element targets that blur when another has focus. Default: every element target in the tour. */
  dofTargets?: string[]
  /** all: every slot plays all along. focused: only the slot the camera is on. Default all. */
  playMode?: 'all' | 'focused'
  /** Showcase-only start options per slot id, read with useShowcaseCard(), e.g. { startAt: 'step-2' }. */
  cards?: Record<string, { startAt?: string }>
  /**
   * Showcase-only settings for the whole section (heroes, one-timeline sections), read with
   * useShowcase(). Off the showcase there are none: the website keeps its own timing.
   */
  section?: SectionSettings
  /** Hold after a signal before moving on, ms. Default: from the movement level. */
  storyHold?: number
  /** Give up waiting this long after arrival, ms. Default 20000. */
  storyTimeout?: number
}

/** Showcase-only settings for the whole section (ShowcaseConfig.section). */
export type SectionSettings = {
  /**
   * How long the section's own timeline waits before it starts, ms, as `useShowcase().delay`.
   * 'arrival': until the camera lands on the first tour step (`useShowcase().arrival`: opening +
   * glide, e.g. 3300ms for Showcase, flat opening 2000 + glide 1300). The section applies it itself.
   */
  delay?: number | 'arrival'
  /** A named starting point the section can read as `useShowcase().startAt` (like cards' startAt). */
  startAt?: string
}
