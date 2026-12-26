import { FRAME } from '../camera'

/** On the section, in CSS px from its top-left at the showcase's worldWidth: x, y. */
export type Point = readonly [number, number]

/** Where the camera is. The section is flat; it turns around the point the camera looks at. */
export type TrailerPose = {
  /** The point of the section in the middle of the frame. */
  at: Point
  /** The section's scale at that point (1 = 1 CSS px per output px at 1920 wide). */
  zoom: number
  /** Degrees, as in CSS: x leans the top away, y the right side, z turns clockwise. */
  rotateX: number
  rotateY: number
  rotateZ: number
}

/** Speed at the start and end of a shot, in times its slowest speed, which it has at `slowest` (0 to 1). */
export type TrailerSpeed = { start: number; end: number; slowest: number }

/**
 * The way so far (0 to 1) at a share `t` of the shot's time: fast, slow, fast. The speed is one smooth
 * valley and never 0, so the camera never stops.
 */
export function progressAt({ start, end, slowest }: TrailerSpeed, t: number) {
  const before = ((start - 1) * slowest) / 3
  const after = ((end - 1) * (1 - slowest)) / 3
  const way =
    t < slowest
      ? t + before * (1 - (1 - t / slowest) ** 3)
      : t + before + after * ((t - slowest) / (1 - slowest)) ** 3
  return way / (1 + before + after)
}

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress

export function trailerPose(from: TrailerPose, to: TrailerPose, progress: number): TrailerPose {
  // By equal factors, not equal steps, or a zoom would seem to slow down on the way in.
  const zoom = from.zoom * (to.zoom / from.zoom) ** progress
  // The pan goes along with the zoom, so a point crosses the screen in a straight, even line.
  const share = Math.abs(from.zoom - to.zoom) < 1e-6 ? progress : (1 / zoom - 1 / from.zoom) / (1 / to.zoom - 1 / from.zoom)
  return {
    at: [mix(from.at[0], to.at[0], share), mix(from.at[1], to.at[1], share)],
    zoom,
    rotateX: mix(from.rotateX, to.rotateX, progress),
    rotateY: mix(from.rotateY, to.rotateY, progress),
    rotateZ: mix(from.rotateZ, to.rotateZ, progress),
  }
}

/** The pose as a CSS transform (origin top left, the frame's perspective on the parent). */
export const transformOf = ({ at, zoom, rotateX, rotateY, rotateZ }: TrailerPose) =>
  `translate(${FRAME.width / 2}px, ${FRAME.height / 2}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg) scale(${zoom}) translate(${-at[0]}px, ${-at[1]}px)`

/** The same in numbers, for the focus. */
export function projectionOf({ at, zoom, ...pose }: TrailerPose) {
  const { width, height, perspective } = FRAME
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const [sinX, cosX] = [Math.sin(radians(pose.rotateX)), Math.cos(radians(pose.rotateX))]
  const [sinY, cosY] = [Math.sin(radians(pose.rotateY)), Math.cos(radians(pose.rotateY))]
  const [sinZ, cosZ] = [Math.sin(radians(pose.rotateZ)), Math.cos(radians(pose.rotateZ))]
  // Per px of the section to the right and down: how far right, down and toward the camera.
  const right = [cosY * cosZ, cosX * sinZ + sinX * sinY * cosZ, sinX * sinZ - cosX * sinY * cosZ]
  const down = [-cosY * sinZ, cosX * cosZ - sinX * sinY * sinZ, sinX * cosZ + cosX * sinY * sinZ]
  const along = (axis: number, [x, y]: Point) => zoom * (right[axis] * (x - at[0]) + down[axis] * (y - at[1]))
  const depth = (point: Point) => 1 - along(2, point) / perspective
  return {
    /** A point's distance from the camera, 1 for the one it looks at. 0 and less is behind the camera. */
    depth,
    /** How much `depth` changes per px of the section, right and down. The same everywhere: it's flat. */
    slope: [(-zoom * right[2]) / perspective, (-zoom * down[2]) / perspective] as Point,
    /** Where a point is in the frame. */
    project: (point: Point): Point => [width / 2 + along(0, point) / depth(point), height / 2 + along(1, point) / depth(point)],
  }
}

export type Projection = ReturnType<typeof projectionOf>
