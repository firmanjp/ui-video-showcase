import type { Pose, Rect } from './camera'

/* ------------------------------------------------------------------------------------------------
 * Depth of field, two styles (ShowcaseConfig.dofStyle). See references/depth-of-field.md.
 * ---------------------------------------------------------------------------------------------- */

/**
 * per-card: every unfocused element target gets its own blur, plus a dim (dark sections) or a wash
 * toward the background (light sections, as opacity: the card fades into the section behind it).
 */
export function applyPerCard(
  pose: Pose,
  targets: string[],
  resolve: (id: string) => HTMLElement | null,
  amount: { blur: number; dim: number; wash: number },
  tone: 'dark' | 'light',
) {
  for (const id of targets) {
    const el = resolve(id)
    if (!el) continue
    const off = 1 - (pose.focus[id] ?? 1)
    if (off < 0.001 || amount.blur <= 0) {
      el.style.filter = ''
      el.style.opacity = ''
      continue
    }
    const dim = tone === 'dark' ? amount.dim : 0
    const wash = tone === 'light' ? amount.wash : 0
    el.style.filter = `blur(${(off * amount.blur).toFixed(2)}px)` + (dim ? ` brightness(${(1 - off * dim).toFixed(3)})` : '')
    el.style.opacity = wash ? (1 - off * wash).toFixed(3) : ''
  }
}

/** Clears per-card filters (between runs, or when a target leaves the list). */
export function clearPerCard(targets: string[], resolve: (id: string) => HTMLElement | null) {
  for (const id of targets) {
    const el = resolve(id)
    if (el) {
      el.style.filter = ''
      el.style.opacity = ''
    }
  }
}

/**
 * layer: one screen-space backdrop blur over the frame, masked with a soft hole on the focused target's
 * projected outline. Works for any target (regions and points too). Sizes in output px at 1920 wide.
 */
export const HOLE_GROW = 40
export const HOLE_SOFTNESS = 20

type Point = { x: number; y: number }

/** A world rect's corners on screen, through the camera transform and the viewport perspective. */
export function projectRect(rect: Rect, transform: string, perspective: number, width: number, height: number): Point[] {
  const matrix = new DOMMatrix(transform)
  const cx = width / 2
  const cy = height / 2
  return [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x + rect.width, rect.y + rect.height],
    [rect.x, rect.y + rect.height],
  ].map(([x, y]) => {
    const p = matrix.transformPoint(new DOMPoint(x, y, 0, 1))
    const f = perspective / (perspective - p.z / p.w)
    return { x: cx + (p.x / p.w - cx) * f, y: cy + (p.y / p.w - cy) * f }
  })
}

/** Weighted blend of outlines (a glide between two targets slides the hole across). */
export function blendOutlines(outlines: { points: Point[]; weight: number }[]): Point[] | null {
  const total = outlines.reduce((sum, o) => sum + o.weight, 0)
  if (total < 1e-6) return null
  return [0, 1, 2, 3].map((k) => ({
    x: outlines.reduce((sum, o) => sum + o.points[k].x * o.weight, 0) / total,
    y: outlines.reduce((sum, o) => sum + o.points[k].y * o.weight, 0) / total,
  }))
}

/** The layer's alpha mask as an SVG data URL: opaque everywhere, a feathered hole on `outline`. */
export function holeMask(outline: Point[] | null, width: number, height: number, scale: number) {
  const box = `x="0" y="0" width="${width}" height="${height}"`
  const hole = outline
    ? `<path d="M${outline.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z" fill="#000" stroke="#000" ` +
      `stroke-width="${(HOLE_GROW * 2 * scale).toFixed(1)}" stroke-linejoin="round" filter="url(#f)"/>`
    : ''
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><filter id="f" ${box} filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="${(HOLE_SOFTNESS * scale).toFixed(1)}"/></filter>` +
    `<mask id="m" ${box} maskUnits="userSpaceOnUse"><rect ${box} fill="#fff"/>${hole}</mask></defs>` +
    `<rect ${box} fill="#000" mask="url(#m)"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
