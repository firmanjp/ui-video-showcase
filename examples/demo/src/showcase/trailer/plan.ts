import { FRAME, LEVELS, orderTour, resolveLevel, type Rect } from '../camera'
import type { CameraStyle, FocusPlace, ShowcaseConfig, TourStep, TrailerShot } from '../types'
import type { Point, TrailerPose } from './camera'
import type { Lens } from './focus'

/** Trailer is a style of its own: hard cuts on a beat instead of one gliding camera. */
export const isTrailer = (style: CameraStyle) => style.kind === 'trailer'

/** A trailer style in numbers. Everything comes from LEVELS.trailer in ../camera.ts. */
export function resolveTrailer(style: CameraStyle) {
  const levels = LEVELS.trailer
  const [tiltName, tiltFactor] = resolveLevel(style.tilt)
  const [moveName, speedFactor] = resolveLevel(style.movement)
  const [blurName, blurFactor] = resolveLevel(style.blur)
  const tilt = levels.tilt[tiltName]
  const { beat, speed } = levels.movement[moveName]
  const blur = levels.blur[blurName]
  return {
    tilt: { x: tilt.x * tiltFactor, y: tilt.y * tiltFactor, z: tilt.z * tiltFactor },
    beat: beat / speedFactor,
    speed,
    lens: { ...levels.lens, blur: blur.blur * blurFactor, fade: Math.min(0.9, blur.fade * blurFactor) } satisfies Lens,
  }
}

/** Turns a plan in a trailer style into shots, once its targets are measured. Deterministic. */
export function planTrailer(config: ShowcaseConfig, rects: Record<string, Rect>): TrailerShot[] {
  const { plan } = config
  const { style } = plan
  const levels = LEVELS.trailer
  const { tilt, beat: styleBeat } = resolveTrailer(style)
  const beat = plan.trailer?.beat ?? styleBeat
  const { section } = rects
  const known = plan.tour.filter((step) => rects[step.target])
  const steps = plan.order === 'as-written' ? (style.path === 'single' ? known.slice(0, 1) : known) : orderTour(plan.tour, rects, style)
  const firstSide = style.start.includes('right') ? -1 : 1
  const lean = style.start.includes('bottom') ? -1 : 1

  const zoomFor = (rect: Rect) => {
    if (typeof style.zoom === 'number') return style.zoom
    const [name, factor] = resolveLevel(style.zoom)
    return Math.min(levels.maxZoom, levels.zoom[name] * factor * Math.min(FRAME.width / rect.width, FRAME.height / rect.height))
  }

  /** The whole section, lightly tilted and all in focus. */
  const wide = (name: string, side: number, length: number, lead: number, adjust: TourStep['adjust']) =>
    trailerShot({ name, target: 'section', rect: section, zoom: levels.wide.fill * Math.min(FRAME.width / section.width, FRAME.height / section.height), angles: levels.wide.tilt, side, lean, length, lead, focus: null, pan: 0, adjust })

  const shots: TrailerShot[] = []
  const side = () => (shots.length % 2 ? -firstSide : firstSide)
  if (style.open === 'flat') shots.push(wide('Open (wide)', side(), beat, 0, plan.openAdjust))
  for (const step of steps) {
    const rect = rects[step.target]
    const shot = trailerShot({
      name: step.name ?? step.target,
      target: step.target,
      rect,
      zoom: zoomFor(rect),
      angles: tilt,
      side: side(),
      lean,
      length: beat,
      lead: step.lead ?? 0,
      focus: resolveLevel(style.blur)[0] === 'off' ? null : focusOf(step, rects),
      pan: levels.pan,
      adjust: step.adjust,
    })
    if (step.sharp !== undefined) shot.sharp = step.sharp
    shot.slot = step.slot ?? step.target
    if (step.wait && typeof step.wait === 'object' && 'moment' in step.wait) shot.moment = step.wait.moment
    shots.push(shot)
  }
  if (style.close === 'flat') shots.push(wide('Close (wide)', side(), beat + levels.lastExtra, plan.trailer?.closeLead ?? levels.closeLead, plan.closeAdjust))
  if (plan.trailer?.last !== undefined && shots.length) shots[shots.length - 1].duration = plan.trailer.last
  return plan.trailer?.edit ? plan.trailer.edit(shots) : shots
}

type ShotInput = {
  name: string
  target: string
  rect: Rect
  zoom: number
  angles: { x: number; y: number; z: number }
  /** 1 or -1: which side the tilt comes from. */
  side: number
  /** 1 or -1: the top or the bottom leans away. */
  lean: number
  length: number
  lead: number
  focus: TrailerShot['focus']
  /** How far the target travels on screen during the shot, output px. */
  pan: number
  adjust: TourStep['adjust']
}

function trailerShot({ name, target, rect, zoom, angles, side, lean, length, lead, focus, pan, adjust = {} }: ShotInput): TrailerShot {
  const { travel } = LEVELS.trailer
  const pose = (scale: number, angle: number, way: number): TrailerPose => {
    const z = zoom * scale * (adjust.zoom ?? 1)
    // Mostly sideways, with a little up: from one side of the target to just past its middle.
    const offset = [(adjust.offsetX ?? 0) + pan * way * side, (adjust.offsetY ?? 0) + pan * way * 0.4]
    return {
      at: [rect.x + rect.width / 2 - offset[0] / z, rect.y + rect.height / 2 - offset[1] / z],
      zoom: z,
      rotateX: angles.x * (1 + (angle - 1) * 0.4) * lean + (adjust.rotateX ?? 0),
      rotateY: angles.y * angle * side + (adjust.rotateY ?? 0),
      rotateZ: angles.z * angle * side + (adjust.rotateZ ?? 0),
    }
  }
  return {
    name,
    target,
    duration: length,
    lead,
    from: pose(travel.zoomFrom, 1, travel.panFrom),
    to: pose(travel.zoomTo, travel.settle, travel.panTo),
    focus,
  }
}

/** A step's focus in section coordinates. Default: the middle of its target. */
function focusOf(step: TourStep, rects: Record<string, Rect>): TrailerShot['focus'] {
  const place = (value: FocusPlace): Point => {
    const [rect, [x, y]] = typeof value === 'string' ? [rects[value], [0.5, 0.5]] : [rects[step.target], value]
    if (!rect) {
      console.warn(`[showcase] step "${step.name ?? step.target}": its focus names an unknown target "${value}"`)
      return place([0.5, 0.5])
    }
    return [rect.x + rect.width * x, rect.y + rect.height * y]
  }
  const focus = step.focus ?? [0.5, 0.5]
  if (typeof focus === 'string' || !('from' in focus || 'follow' in focus)) return { at: place(focus as FocusPlace) }
  if ('follow' in focus) return { follow: focus.follow, at: place(focus.follow) }
  return { from: place(focus.from), to: place(focus.to), start: focus.start ?? 200, end: focus.end ?? 1000 }
}

/** When each shot starts, ms: hard cuts, one right after the other. */
export function trailerStarts(shots: TrailerShot[]) {
  let time = 0
  return shots.map(({ duration }) => {
    const start = time
    time += duration
    return start
  })
}
