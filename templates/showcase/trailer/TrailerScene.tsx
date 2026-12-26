import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { FRAME, type Rect } from '../camera'
import { config as project } from '../config'
import { ShowcaseApiContext, ShowcaseRuntimeContext, type ShowcaseApi, type ShowcaseRuntime } from '../context'
import { DEBUG_LABEL, DebugBoxes, debugFromUrl, roundRect } from '../debug'
import { WORLD_ATTRIBUTE } from '../inView'
import type { ShowcaseControl } from '../Showcase'
import type { ShowcaseConfig, TrailerShot } from '../types'
import { progressAt, projectionOf, trailerPose, transformOf, type Point } from './camera'
import { frameFade, layerBlurs, layerMasks, sectionFade, smooth, type Lens } from './focus'
import { planTrailer, resolveTrailer, trailerStarts } from './plan'

const controlWindow = window as unknown as Record<string, ShowcaseControl | undefined>

/**
 * A shot that has started before its cut is drawn this long before it, ms: the browser needs a moment for
 * a picture this large. Too faint to change a pixel, but unlike with 0 the browser draws it.
 */
const PREPARE = 1000
const UNSEEN = '0.001'
/** Text is laid out at most this many times its size (memory grows with the square). */
const MAX_RESOLUTION = 6

/** `&shot=<n>` (from 1): only that shot, on a clock that waits for the renderer. Null: the whole trailer. */
function shotFromUrl() {
  const value = Number(new URLSearchParams(window.location.search).get('shot'))
  return Number.isInteger(value) && value >= 1 ? value - 1 : null
}

/**
 * The Trailer style: hard cuts on a beat. Every shot has its own fresh copy of the section, mounted
 * `lead` ms before its cut, so a shot looks the same alone as in the whole trailer. Plays once, then
 * holds. Press R to replay.
 */
export default function TrailerScene({ config }: { config: ShowcaseConfig }) {
  const { targets, background, tone, worldWidth } = config
  const style = useMemo(() => resolveTrailer(config.plan.style), [config.plan.style])
  const only = useMemo(shotFromUrl, [])
  const debug = useMemo(debugFromUrl, [])
  /** run: a new value gives every shot a new copy. probe: the flat copy the targets are measured on. */
  const [copies, setCopies] = useState<{ run: number; probe: boolean; shots: number[] }>({ run: 0, probe: true, shots: [] })
  const [scale, setScale] = useState(() => window.innerWidth / FRAME.width)
  const mounted = useRef<number[]>([])
  const run = useRef(0)
  const stageRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  const fadeRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const planes = useRef(new Map<number, HTMLElement>())
  const shotsRef = useRef<TrailerShot[]>([])
  const startsRef = useRef<number[]>([])
  const rectsRef = useRef<Record<string, Rect>>({})
  const sectionSize = useRef({ width: worldWidth, height: 0 })
  /** The scene background continues the section's own, so the fade may cover both. */
  const seamless = useRef(true)
  const startTime = useRef<number | null>(null)
  const signals = useRef(new Map<number, Record<string, number>>())
  const lastShot = useRef(-1)

  /** Where the clock starts: before 0 when a shot needs its section to have started earlier than that. */
  const opening = useCallback(() => {
    const cuts = shotsRef.current.map(({ lead }, i) => startsRef.current[i] - lead)
    return only !== null ? (cuts[only] ?? 0) : Math.min(0, ...cuts)
  }, [only])
  const now = useCallback(() => opening() + (startTime.current === null ? 0 : performance.now() - startTime.current), [opening])
  const total = useCallback(() => shotsRef.current.reduce((sum, { duration }) => sum + duration, 0), [])

  /** Runs `read` with one copy's camera off (getBoundingClientRect then gives section coordinates). */
  const flat = useCallback(<T,>(index: number, read: () => T): T => {
    const elements = [stageRef.current, planes.current.get(index)].filter((el): el is HTMLElement => Boolean(el))
    const before = elements.map((el) => el.style.transform)
    for (const el of elements) el.style.transform = 'none'
    try {
      return read()
    } finally {
      elements.forEach((el, i) => (el.style.transform = before[i]))
    }
  }, [])

  const signal = useCallback(
    (index: number, copyRun: number, key: string) => {
      if (copyRun !== run.current || startTime.current === null) return
      const heard = signals.current.get(index) ?? {}
      signals.current.set(index, heard)
      if (heard[key] !== undefined) return
      heard[key] = now()
      if (!navigator.webdriver) console.info(`[showcase] ${key} ${((heard[key] - startsRef.current[index]) / 1000).toFixed(2)}s after the cut to "${shotsRef.current[index].name}"`)
    },
    [now],
  )

  /** The middle of a target that moves, in the copy on screen. */
  const middleOf = useCallback(
    (index: number, id: string): Point | null => {
      const world = planes.current.get(index)?.querySelector<HTMLElement>(`[${WORLD_ATTRIBUTE}]`)
      const target = targets[id]
      if (!world || !target || !('selector' in target)) return null
      const element = world.querySelectorAll(target.selector)[target.index ?? 0]
      if (!element) return null
      return flat(index, () => {
        const [base, r] = [world.getBoundingClientRect(), element.getBoundingClientRect()]
        return [r.left - base.left + r.width / 2, r.top - base.top + r.height / 2]
      })
    },
    [flat, targets],
  )

  const frame = useCallback(() => {
    const shots = shotsRef.current
    const starts = startsRef.current
    if (!shots.length || startTime.current === null) return
    const t = now()
    const end = total()
    const live = only !== null ? [only] : shots.map((_, i) => i)
    const visible = live.filter((i) => t >= starts[i]).at(-1) ?? -1

    // Mount each shot's copy `lead` before its cut, and drop it after the next one. The last one stays.
    const wanted = live.filter((i) => t >= starts[i] - shots[i].lead && (t < starts[i] + shots[i].duration || i === live.at(-1)))
    if (wanted.join() !== mounted.current.join()) {
      mounted.current = wanted
      flushSync(() => setCopies({ run: run.current, probe: false, shots: wanted }))
    }

    /** Puts a copy where its shot's camera sees it. */
    const film = (index: number, time: number) => {
      const { from, to, duration } = shots[index]
      const pose = trailerPose(from, to, progressAt(style.speed, Math.max(0, Math.min(1, time / duration))))
      const plane = planes.current.get(index)
      if (plane) plane.style.transform = transformOf(pose)
      return pose
    }
    for (const i of mounted.current) {
      const plane = planes.current.get(i)
      if (!plane) continue
      const soon = i > visible && only === null && starts[i] - t <= PREPARE
      plane.style.visibility = i === visible || soon ? '' : 'hidden'
      // Hidden alone isn't enough: SVG filters are drawn anyway, and take memory from the shot on screen.
      plane.style.opacity = i === visible ? '' : soon ? UNSEEN : '0'
      if (soon) film(i, 0)
    }

    const lensLayers = lensRef.current!
    const fade = fadeRef.current!
    const shot = shots[visible]
    if (!shot) {
      lensLayers.style.display = 'none'
      fade.style.backgroundImage = 'none'
      return
    }
    if (visible !== lastShot.current) {
      lastShot.current = visible
      if (!navigator.webdriver) console.info(`[showcase] shot: ${shot.name}`)
      if (labelRef.current) labelRef.current.textContent = `shot ${visible + 1}/${shots.length}: ${shot.name}`
    }
    const time = Math.min(t, end) - starts[visible]
    const projection = projectionOf(film(visible, time))
    const plane = planes.current.get(visible)
    const lens: Lens = { ...style.lens, sharp: shot.sharp ?? style.lens.sharp, fade: tone === 'light' ? style.lens.fade : 0 }
    const { focus } = shot
    const point =
      focus &&
      ('follow' in focus
        ? (middleOf(visible, focus.follow) ?? focus.at)
        : 'at' in focus
          ? focus.at
          : mixPoint(focus.from, focus.to, smooth((time - focus.start) / Math.max(1, focus.end - focus.start))))
    const masks = point && lens.blur > 0 ? layerMasks(point, projection, lens) : null
    lensLayers.style.display = masks ? '' : 'none'
    masks?.forEach((mask, i) => ((lensLayers.children[i] as HTMLElement).style.maskImage = mask))
    fade.style.backgroundImage = masks && seamless.current ? frameFade(point!, projection, lens) : 'none'
    const onSection = plane?.lastElementChild as HTMLElement | null | undefined
    if (onSection) onSection.style.backgroundImage = masks && !seamless.current ? sectionFade(point!, projection, lens, sectionSize.current) : 'none'
  }, [now, total, only, style, tone, middleOf])

  const start = useCallback(() => {
    run.current += 1
    startTime.current = null
    lastShot.current = -1
    signals.current.clear()
    mounted.current = []
    // Plan from a flat copy of the section first. No shot uses it.
    flushSync(() => setCopies({ run: run.current, probe: true, shots: [] }))
    const world = probeRef.current!
    const { rects, continues } = flat(-1, () => measure(world, config))
    sectionSize.current = { width: rects.section.width, height: rects.section.height }
    seamless.current = continues
    rectsRef.current = rects
    if (debug) console.table(Object.fromEntries(Object.entries(rects).map(([id, rect]) => [id, roundRect(rect)])))
    shotsRef.current = planTrailer(config, rects)
    startsRef.current = trailerStarts(shotsRef.current)
    flushSync(() => setCopies({ run: run.current, probe: false, shots: [] }))
    startTime.current = performance.now()
    frame()
  }, [config, debug, flat, frame])

  useEffect(() => {
    let raf = 0
    let cancelled = false
    const loop = () => {
      frame()
      raf = requestAnimationFrame(loop)
    }
    // The flat copy is there from the first render: a font only starts loading once text on the page is laid
    // out in it, and until then `ready` says yes too early.
    void probeRef.current?.offsetWidth
    document.fonts.ready.then(() => {
      if (cancelled) return
      start()
      controlWindow[project.handle] = {
        ready: true,
        // A trailer loops with one more hard cut: nothing to glide back to or to crossfade.
        loop: false,
        status: () => ({ t: now(), total: total() }),
        timeline: () =>
          shotsRef.current.map(({ name, duration, slot, moment }, i) => {
            const heard = signals.current.get(i)
            return { name, start: startsRef.current[i], duration, signalAt: heard?.[`moment:${moment}`] ?? heard?.[`story:${slot}`] }
          }),
        shots: shotsRef.current.map(({ name, duration, lead }, i) => ({ name, duration, lead, start: startsRef.current[i] })),
        arrival: 0,
        start,
        frame,
        storyDone: (slotId) => signal(Math.max(0, lastShot.current), run.current, `story:${slotId}`),
        moment: (name) => signal(Math.max(0, lastShot.current), run.current, `moment:${name}`),
      }
      raf = requestAnimationFrame(loop)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') start()
    }
    const onResize = () => setScale(window.innerWidth / FRAME.width)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      delete controlWindow[project.handle]
    }
  }, [frame, start, now, total, signal])

  // In a small preview, the full size would only cost memory.
  const shown = Math.min(1, scale)
  const top = (window.innerHeight - FRAME.height * scale) / 2
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background }}>
      <div
        ref={stageRef}
        style={{ ...FULL_FRAME, overflow: 'hidden', transformOrigin: '0 0', transform: scale === 1 && top === 0 ? 'none' : `translate(0px, ${top}px) scale(${scale})` }}
      >
        <div style={{ ...FULL_FRAME, perspective: FRAME.perspective }}>
          {copies.probe && (
            <div ref={probeRef} {...{ [WORLD_ATTRIBUTE]: '' }} style={{ position: 'absolute', top: 0, left: 0, width: worldWidth, visibility: 'hidden' }}>
              <SectionCopy config={config} index={-1} run={copies.run} signal={signal} flat={flat} />
            </div>
          )}
          {copies.shots.map((i) => {
            const { from, to } = shotsRef.current[i]
            // Laid out larger and scaled back down: the browser draws a tilted layer at the size it's laid
            // out in, then only stretches that picture. So text stays sharp, and doesn't shimmer.
            const resolution = Math.max(0.5, Math.min(MAX_RESOLUTION, Math.max(from.zoom, to.zoom) * 1.15)) * shown
            return (
              <div
                key={`${copies.run}-${i}`}
                ref={(el) => {
                  if (el) planes.current.set(i, el)
                  else planes.current.delete(i)
                }}
                data-shot={i + 1}
                // Its opacity changes at the cut: without this, all of it would be drawn anew right then.
                style={{ position: 'absolute', top: 0, left: 0, width: worldWidth, transformOrigin: '0 0', visibility: 'hidden', opacity: 0, willChange: 'opacity' }}
              >
                <div style={{ width: worldWidth, transformOrigin: '0 0', transform: `scale(${1 / resolution})`, willChange: 'transform' }}>
                  <div {...{ [WORLD_ATTRIBUTE]: '' }} style={{ width: worldWidth, zoom: resolution }}>
                    <SectionCopy config={config} index={i} run={copies.run} signal={signal} flat={flat} slot={shotsRef.current[i].slot} />
                  </div>
                </div>
                {debug && <DebugBoxes rects={rectsRef.current} />}
                {/* Last: the fade, when the scene background is not the section's own. */}
                <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, width: worldWidth, height: sectionSize.current.height, pointerEvents: 'none' }} />
              </div>
            )
          })}
        </div>
        {/* The lens: blur layers that grow away from the sharp line, then the fade toward white. */}
        <div ref={lensRef} aria-hidden style={{ ...FULL_FRAME, pointerEvents: 'none', display: 'none' }}>
          {layerBlurs(style.lens).map((blur, i) => (
            <div key={i} style={{ ...FULL_FRAME, backdropFilter: `blur(${blur}px)` }} />
          ))}
        </div>
        <div ref={fadeRef} aria-hidden style={{ ...FULL_FRAME, pointerEvents: 'none' }} />
      </div>
      {debug && <div ref={labelRef} style={DEBUG_LABEL} />}
    </div>
  )
}

const FULL_FRAME: CSSProperties = { position: 'absolute', top: 0, left: 0, width: FRAME.width, height: FRAME.height }

const mixPoint = (a: Point, b: Point, p: number): Point => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]

/** Target boxes in section coordinates, and whether the scene background is the section's own. */
function measure(world: HTMLElement, { targets, background }: ShowcaseConfig) {
  const base = world.getBoundingClientRect()
  const rects: Record<string, Rect> = { section: { x: 0, y: 0, width: base.width, height: base.height } }
  for (const [id, target] of Object.entries(targets)) {
    if ('selector' in target) {
      const r = world.querySelectorAll(target.selector)[target.index ?? 0]?.getBoundingClientRect()
      if (r) rects[id] = { x: r.left - base.left, y: r.top - base.top, width: r.width, height: r.height }
      else console.warn(`[showcase] target "${id}": nothing matches ${target.selector}`)
    } else if ('region' in target) {
      rects[id] = { ...target.region }
    } else {
      const { point, width = 480, height = 320 } = target
      rects[id] = { x: point.x - width / 2, y: point.y - height / 2, width, height }
    }
  }
  const swatch = world.appendChild(document.createElement('i'))
  swatch.style.backgroundColor = background
  const scene = getComputedStyle(swatch).backgroundColor
  swatch.remove()
  const own = world.firstElementChild ? getComputedStyle(world.firstElementChild).backgroundColor : scene
  return { rects, continues: own === scene || own === 'rgba(0, 0, 0, 0)' }
}

type CopyProps = {
  config: ShowcaseConfig
  index: number
  run: number
  /** The slot this shot is about (playMode 'focused': the only one that plays). */
  slot?: string
  signal: (index: number, run: number, key: string) => void
  flat: <T>(index: number, read: () => T) => T
}

/** One copy of the section, with the same showcase hooks as in every other style. */
function SectionCopy({ config, index, run, slot, signal, flat }: CopyProps) {
  const { Section, playMode = 'all', cards, section } = config
  const delay = typeof section?.delay === 'number' ? section.delay : 0
  const startAt = section?.startAt
  const api = useMemo<ShowcaseApi>(
    () => ({
      storyDone: (slotId) => signal(index, run, `story:${slotId}`),
      moment: (name) => signal(index, run, `moment:${name}`),
      flat: (read) => flat(index, read),
      arrival: 0,
      delay,
      startAt,
    }),
    [index, run, signal, flat, delay, startAt],
  )
  const runtime = useMemo<ShowcaseRuntime>(
    () => ({ run, playing: playMode === 'all' ? 'all' : (slot ?? null), epochs: {}, cards: cards ?? {}, storyDone: api.storyDone, moment: api.moment, flat: api.flat }),
    [run, playMode, slot, cards, api],
  )
  return (
    <ShowcaseApiContext.Provider value={api}>
      <ShowcaseRuntimeContext.Provider value={runtime}>
        <Section />
      </ShowcaseRuntimeContext.Provider>
    </ShowcaseApiContext.Provider>
  )
}
