import type { BlurLevel, CameraStyle, Level, MovementLevel, Shot, ShotAdjust, ShotPlan, ShowcaseConfig, TiltLevel, ZoomLevel } from './types'

export type Rect = { x: number; y: number; width: number; height: number }

/** The frame the camera composes for. Other window sizes scale the whole shot. */
export const FRAME = { width: 1920, height: 1080, perspective: 1600 }

/* ================================================================================================
 * LEVELS: every camera knob and the numbers behind it. Change a look here, in one place.
 * ============================================================================================== */
export const LEVELS = {
  /** Share of the frame the target fills (by its tighter side). */
  zoom: { wide: 0.5, medium: 0.68, close: 0.86 } satisfies Record<ZoomLevel, number>,
  /** Never zoom past this (small targets such as a button would fill the screen). */
  maxZoom: 2.5,
  /** Angles in degrees: x leans the plane back, y turns it sideways, z rolls it. */
  tilt: {
    subtle: { x: 8, y: 4, z: 2 },
    medium: { x: 14, y: 7, z: 4 },
    dramatic: { x: 22, y: 12, z: 7 },
  } satisfies Record<TiltLevel, { x: number; y: number; z: number }>,
  /**
   * Times in ms. move: glide between targets. hold: pause after a target's story is done.
   * minHold: shortest stay on a target. open / close: the flat opening / closing shots.
   * drift: slow zoom added over a hold. ease: cubic-bezier of every glide.
   */
  movement: {
    calm: { move: 1900, hold: 1100, minHold: 1800, open: 2600, close: 4200, drift: 0.035, ease: [0.4, 0, 0.2, 1] },
    normal: { move: 1300, hold: 800, minHold: 1300, open: 2000, close: 3400, drift: 0.05, ease: [0.45, 0, 0.2, 1] },
    snappy: { move: 750, hold: 450, minHold: 800, open: 1300, close: 2400, drift: 0.025, ease: [0.75, 0, 0.15, 1] },
  } satisfies Record<MovementLevel, Movement>,
  /** blur: CSS px on unfocused targets. dim: brightness drop (dark sections). wash: fade toward the background (light sections). */
  blur: {
    off: { blur: 0, dim: 0, wash: 0 },
    soft: { blur: 4, dim: 0.25, wash: 0.25 },
    strong: { blur: 8, dim: 0.45, wash: 0.45 },
  } satisfies Record<BlurLevel, Blur>,
  /** Flat full view: share of the frame the whole section fills. */
  flatFill: 0.9,
  /** Slow sideways drift over a hold, output px, toward the next target. */
  driftPx: 14,

  /** The Trailer style (trailer/): the same knobs, with their own numbers. Times in ms, angles in degrees. */
  trailer: {
    /** Share of the frame the target fills (by its tighter side). Over 1: cropped, only part of it shows. */
    zoom: { wide: 0.75, medium: 1, close: 1.3 } satisfies Record<ZoomLevel, number>,
    maxZoom: 5.5,
    tilt: {
      subtle: { x: 16, y: 7, z: 3 },
      medium: { x: 25, y: 11, z: 5 },
      dramatic: { x: 34, y: 15, z: 7 },
    } satisfies Record<TiltLevel, { x: number; y: number; z: number }>,
    /** beat: from one cut to the next. speed: at a shot's start and end, in times its slowest speed, at `slowest` (0 to 1). */
    movement: {
      calm: { beat: 2800, speed: { start: 1.7, end: 1.3, slowest: 0.52 } },
      normal: { beat: 2200, speed: { start: 2, end: 1.5, slowest: 0.52 } },
      snappy: { beat: 1600, speed: { start: 2.6, end: 1.8, slowest: 0.52 } },
    } satisfies Record<MovementLevel, { beat: number; speed: { start: number; end: number; slowest: number } }>,
    /** blur: at its strongest, output px. fade: how much white is over what's fully blurred (light sections only). */
    blur: {
      off: { blur: 0, fade: 0 },
      soft: { blur: 6, fade: 0.18 },
      strong: { blur: 10, fade: 0.3 },
    } satisfies Record<BlurLevel, { blur: number; fade: number }>,
    /** sharp: half the width of the sharp band. reach: from there to the full blur, output px. growth: over 1 starts more gently. */
    lens: { sharp: 110, reach: 400, growth: 1.3 },
    /** How far a target travels across the screen in a shot, output px. */
    pan: 180,
    /** A shot's zoom from and to (× the target's zoom), its pan from and to (× pan), and how much of the tilt is left at the end. */
    travel: { zoomFrom: 0.9, zoomTo: 1.06, panFrom: -0.6, panTo: 0.25, settle: 0.7 },
    /** The wide shots of the whole section: all in focus. */
    wide: { fill: 0.84, tilt: { x: 14, y: 9, z: 3.4 } },
    /** The closing wide shot stays this much longer than a beat, and starts this far into the section's own animation. */
    lastExtra: 1000,
    closeLead: 3000,
  },
}

type Movement = { move: number; hold: number; minHold: number; open: number; close: number; drift: number; ease: readonly [number, number, number, number] }
type Blur = { blur: number; dim: number; wash: number }

/* ================================================================================================
 * PRESETS: recommended combinations. Spread one and override any knob:
 *   style: { ...presets.elegant, start: 'bottom-left', tilt: ['dramatic', 0.8] }
 * ============================================================================================== */
export const presets = {
  /** Slow, gentle, mostly flat. Good for calm brands and dense content. */
  elegant: { zoom: 'medium', tilt: 'subtle', movement: 'calm', blur: 'soft', start: 'left', path: 'in-order', open: 'flat', close: 'flat' },
  /** Close, steep and quick. Starts in the detail. Good for launches and social clips. */
  bold: { zoom: 'close', tilt: 'dramatic', movement: 'snappy', blur: 'strong', start: 'right', path: 'zig-zag', open: 'detail', close: 'flat' },
  /** The balanced default: a clear tour of every part. */
  showcase: { zoom: 'medium', tilt: 'medium', movement: 'normal', blur: 'soft', start: 'top-left', path: 'zig-zag', open: 'flat', close: 'flat' },
  /** One part only: push in, stay, pull back. Good for heroes and single features. */
  spotlight: { zoom: 'close', tilt: 'medium', movement: 'calm', blur: 'strong', start: 'centre', path: 'single', open: 'flat', close: 'flat' },
  /** Hard cuts on a beat, steep close-ups that never stop moving, a lens-like focus. Good for launches and teasers. */
  trailer: { kind: 'trailer', zoom: 'close', tilt: 'dramatic', movement: 'normal', blur: 'strong', start: 'left', path: 'in-order', open: 'detail', close: 'flat' },
} as const satisfies Record<string, CameraStyle>

/* ================================================================================================
 * Resolving a style into numbers
 * ============================================================================================== */

export function resolveLevel<L extends string>(value: Level<L>): [L, number] {
  return typeof value === 'string' ? [value, 1] : [value[0], value[1]]
}

export function resolveStyle(style: CameraStyle) {
  const [tiltName, tiltFactor] = resolveLevel(style.tilt)
  const [moveName, speed] = resolveLevel(style.movement)
  const [blurName, blurFactor] = resolveLevel(style.blur)
  const t = LEVELS.tilt[tiltName]
  const m = LEVELS.movement[moveName]
  const b = LEVELS.blur[blurName]
  const slow = 1 / speed
  return {
    /** Exact zoom, or a fill share of the frame (resolved per target). */
    zoom: (typeof style.zoom === 'number'
      ? { exact: style.zoom }
      : { fill: LEVELS.zoom[resolveLevel(style.zoom)[0]] * resolveLevel(style.zoom)[1] }) as { exact: number } | { fill: number },
    tilt: { x: t.x * tiltFactor, y: t.y * tiltFactor, z: t.z * tiltFactor },
    movement: {
      move: m.move * slow,
      hold: m.hold * slow,
      minHold: m.minHold * slow,
      open: m.open * slow,
      close: m.close * slow,
      drift: m.drift,
      ease: m.ease,
    },
    blur: { blur: b.blur * blurFactor, dim: Math.min(0.9, b.dim * blurFactor), wash: Math.min(0.9, b.wash * blurFactor) },
  }
}

/* ================================================================================================
 * Planning: plan + measured rects → shots
 * ============================================================================================== */

const centre = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })

/** Zoom that makes `rect` fill `fill` of the frame (by its tighter side). */
export function fitZoom(rect: Rect, fill: number) {
  return Math.min(LEVELS.maxZoom, fill * Math.min(FRAME.width / rect.width, FRAME.height / rect.height))
}

/** Orders tour steps by where the camera starts and the path (rows grouped by their vertical centre). */
export function orderTour<T extends { target: string }>(steps: T[], rects: Record<string, Rect>, style: CameraStyle): T[] {
  const known = steps.filter((s) => rects[s.target])
  if (style.path === 'single') return known.slice(0, 1)
  const section = rects.section
  if (style.start === 'centre') {
    const c = centre(section)
    const d = (s: T) => Math.hypot(centre(rects[s.target]).x - c.x, centre(rects[s.target]).y - c.y)
    return [...known].sort((a, b) => d(a) - d(b))
  }
  const fromRight = style.start.includes('right')
  const fromBottom = style.start.includes('bottom')
  // Group into rows: a step joins a row when its centre sits within half the row's smallest height.
  const rows: T[][] = []
  for (const s of [...known].sort((a, b) => centre(rects[a.target]).y - centre(rects[b.target]).y)) {
    const r = rects[s.target]
    const row = rows.find((row) => {
      const first = rects[row[0].target]
      return Math.abs(centre(first).y - centre(r).y) < Math.min(first.height, r.height) / 2
    })
    if (row) row.push(s)
    else rows.push([s])
  }
  if (fromBottom) rows.reverse()
  return rows.flatMap((row, i) => {
    const sorted = [...row].sort((a, b) => centre(rects[a.target]).x - centre(rects[b.target]).x)
    const reverse = style.path === 'zig-zag' ? fromRight !== (i % 2 === 1) : fromRight
    return reverse ? sorted.reverse() : sorted
  })
}

function adjusted(shot: Shot, adjust?: ShotAdjust): Shot {
  if (!adjust) return shot
  return {
    ...shot,
    zoom: shot.zoom * (adjust.zoom ?? 1),
    rotateX: shot.rotateX + (adjust.rotateX ?? 0),
    rotateY: shot.rotateY + (adjust.rotateY ?? 0),
    rotateZ: shot.rotateZ + (adjust.rotateZ ?? 0),
    offsetX: shot.offsetX + (adjust.offsetX ?? 0),
    offsetY: shot.offsetY + (adjust.offsetY ?? 0),
  }
}

/** Turns a showcase's plan into shots, once its targets are measured. Deterministic. */
export function planShots(config: ShowcaseConfig, rects: Record<string, Rect>, options: { loop?: boolean } = {}): Shot[] {
  const plan: ShotPlan = config.plan
  const style = plan.style
  const s = resolveStyle(style)
  const slots = new Set(config.slots ?? [])
  const steps = plan.order === 'as-written' ? (style.path === 'single' ? plan.tour.slice(0, 1) : plan.tour.filter((t) => rects[t.target])) : orderTour(plan.tour, rects, style)

  const section = rects.section
  const hDir = style.start.includes('right') ? -1 : 1
  const vDir = style.start.includes('bottom') ? -1 : 1
  const flatZoom = fitZoom(section, LEVELS.flatFill)
  const flat = (name: string, move: number, duration: number, driftZoom: number): Shot => ({
    name,
    target: 'section',
    move,
    duration,
    minDuration: duration,
    zoom: flatZoom,
    rotateX: 0,
    rotateY: 0,
    rotateZ: 0,
    offsetX: 0,
    offsetY: 0,
    focus: false,
    drift: { zoom: driftZoom, x: 0, y: 0 },
  })

  const shots: Shot[] = []
  if (style.open === 'flat') shots.push(adjusted(flat('Open (flat)', 0, s.movement.open, s.movement.drift * 0.6), plan.openAdjust))

  steps.forEach((step, i) => {
    const rect = rects[step.target]
    const c = centre(rect)
    // -1 at the section's left edge, +1 at its right edge: the plane turns a little toward each target.
    const nx = section.width ? ((c.x - section.x) / section.width) * 2 - 1 : 0
    const next = steps[i + 1] ? centre(rects[steps[i + 1].target]) : null
    const toward = next ? Math.sign(next.x - c.x) || 0 : hDir
    const wait = step.wait ?? (slots.has(step.slot ?? step.target) ? 'story' : { duration: 2500 })
    const first = shots.length === 0
    const move = first ? 0 : s.movement.move
    const estimate = typeof wait === 'object' && 'duration' in wait ? wait.duration : step.estimate ?? 3000
    const shot: Shot = {
      name: step.name ?? step.target,
      target: step.target,
      move,
      duration: move + estimate + (typeof wait === 'object' && 'duration' in wait ? 0 : s.movement.hold),
      minDuration: move + s.movement.minHold,
      zoom: 'exact' in s.zoom ? s.zoom.exact : fitZoom(rect, s.zoom.fill),
      rotateX: s.tilt.x * vDir,
      rotateY: -s.tilt.y * hDir + s.tilt.y * 0.5 * nx,
      rotateZ: s.tilt.z * hDir * (i % 2 === 0 ? 1 : 0.75),
      offsetX: 0,
      offsetY: 0,
      focus: s.blur.blur > 0 || config.dofStyle === 'layer',
      drift: { zoom: s.movement.drift, x: LEVELS.driftPx * toward, y: 0 },
    }
    if (wait === 'story') {
      shot.restart = step.slot ?? step.target
      shot.wait = `story:${shot.restart}`
    } else if ('moment' in wait) {
      shot.wait = `moment:${wait.moment}`
    } else {
      shot.minDuration = shot.duration
    }
    shots.push(adjusted(shot, step.adjust))
  })

  const loop = options.loop ?? plan.loop ?? false
  if (style.close === 'flat' && !loop) shots.push(adjusted(flat('Close (flat)', s.movement.close * 0.55, s.movement.close, -s.movement.drift * 0.4), plan.closeAdjust))
  const edited = plan.edit ? plan.edit(shots) : shots
  return loop ? [...edited, loopBack(edited[0], s.movement)] : edited
}

/**
 * When the camera lands on the first tour step, ms from the start: the first tour shot's start plus its
 * glide (0 when the showcase opens straight on the detail). From the planned shots: a shot before it
 * that waits for a signal can only make the real arrival later.
 */
export function arrivalTime(shots: Shot[]) {
  const first = shots.findIndex((shot) => shot.target !== 'section')
  if (first <= 0) return 0
  return shots.slice(0, first).reduce((sum, shot) => sum + shot.duration, 0) + shots[first].move
}

/** How long a loop's last framing stays still: the renderer's crossfade (LOOP.fade) happens inside it. */
export const LOOP = { hold: 1200, fade: 500 }

/**
 * Seamless loop: glide back to the first shot's framing (its pose at t = 0, before its drift) and stay
 * still, so the last frame matches the first. Never restarts a card or waits for a signal.
 */
function loopBack(first: Shot, movement: { close: number; minHold: number }): Shot {
  const move = movement.close * 0.55
  const duration = move + Math.max(LOOP.hold, movement.minHold)
  return {
    ...first,
    name: 'Loop back',
    loopBack: true,
    move,
    duration,
    minDuration: duration,
    restart: undefined,
    wait: undefined,
    drift: { zoom: 0, x: 0, y: 0 },
  }
}

/* ================================================================================================
 * Poses
 * ============================================================================================== */

/**
 * Camera pose at one moment. focus: per target, 1 sharp, 0 out of focus (per-card depth of field).
 * blur / hole: the layer style's strength and the targets whose outline stays sharp.
 */
export type Pose = {
  cx: number
  cy: number
  zoom: number
  rotateX: number
  rotateY: number
  rotateZ: number
  offsetX: number
  offsetY: number
  focus: Record<string, number>
  blur: number
  hole: Record<string, number>
}

/** Cubic-bezier easing (the CSS curve), Newton steps with a bisection fallback. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-6) return sampleY(t)
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    let lo = 0, hi = 1
    t = x
    for (let i = 0; i < 30; i++) {
      const v = sampleX(t)
      if (Math.abs(v - x) < 1e-6) break
      if (v < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return sampleY(t)
  }
}

const easeInOutSine = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

export function shotStarts(durations: number[]) {
  let t = 0
  return durations.map((d) => {
    const start = t
    t += d
    return start
  })
}

function shotPose(shot: Shot, holdProgress: number, rects: Record<string, Rect>, dof: string[]): Pose {
  const rect = rects[shot.target] ?? rects.section
  const d = easeInOutSine(holdProgress)
  const focus: Record<string, number> = {}
  const hole: Record<string, number> = {}
  for (const id of dof) {
    focus[id] = shot.focus && id !== shot.target ? 0 : 1
    hole[id] = shot.focus && id === shot.target ? 1 : 0
  }
  return {
    cx: rect.x + rect.width / 2,
    cy: rect.y + rect.height / 2,
    zoom: shot.zoom * (1 + shot.drift.zoom * d),
    rotateX: shot.rotateX,
    rotateY: shot.rotateY,
    rotateZ: shot.rotateZ,
    offsetX: shot.offsetX + shot.drift.x * d,
    offsetY: shot.offsetY + shot.drift.y * d,
    focus,
    blur: shot.focus ? 1 : 0,
    hole,
  }
}

function lerpPose(a: Pose, b: Pose, p: number): Pose {
  const focus: Record<string, number> = {}
  for (const id of Object.keys(a.focus)) focus[id] = lerp(a.focus[id], b.focus[id], p)
  const hole: Record<string, number> = {}
  for (const id of Object.keys(a.hole)) hole[id] = lerp(a.hole[id], b.hole[id], p)
  // Zoom glides in log space, so a big zoom change feels even all the way.
  const zoom = Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom), p))
  return {
    cx: lerp(a.cx, b.cx, p),
    cy: lerp(a.cy, b.cy, p),
    zoom,
    rotateX: lerp(a.rotateX, b.rotateX, p),
    rotateY: lerp(a.rotateY, b.rotateY, p),
    rotateZ: lerp(a.rotateZ, b.rotateZ, p),
    offsetX: lerp(a.offsetX, b.offsetX, p),
    offsetY: lerp(a.offsetY, b.offsetY, p),
    focus,
    blur: lerp(a.blur, b.blur, p),
    hole,
  }
}

/**
 * The pose at time `t` (ms from the start), given each shot's effective length. The drift spans the
 * planned hold, then rests. Deterministic: same inputs, same pose.
 */
export function poseAt(t: number, shots: Shot[], durations: number[], rects: Record<string, Rect>, dof: string[], ease: (p: number) => number) {
  const starts = shotStarts(durations)
  let i = shots.length - 1
  while (i > 0 && t < starts[i]) i--
  const shot = shots[i]
  const local = Math.max(0, t - starts[i])
  const move = i === 0 ? 0 : Math.min(shot.move, shot.duration)
  if (local < move) {
    const from = shotPose(shots[i - 1], 1, rects, dof)
    const to = shotPose(shot, 0, rects, dof)
    return { pose: lerpPose(from, to, ease(local / move)), shot: i }
  }
  const hold = shot.duration - move
  const holdProgress = hold > 0 ? Math.min(1, (local - move) / hold) : 1
  return { pose: shotPose(shot, holdProgress, rects, dof), shot: i }
}
