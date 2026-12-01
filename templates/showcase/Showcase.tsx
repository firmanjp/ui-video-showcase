import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { arrivalTime, cubicBezier, FRAME, planShots, poseAt, resolveStyle, shotStarts, type Rect } from './camera'
import { config as project } from './config'
import { ShowcaseApiContext, ShowcaseRuntimeContext, type MountId, type ShowcaseApi, type ShowcaseRuntime } from './context'
import { applyPerCard, blendOutlines, clearPerCard, holeMask, projectRect } from './depthOfField'
import { WORLD_ATTRIBUTE } from './inView'
import { showcases } from './showcases'
import type { Shot, ShowcaseConfig } from './types'

/**
 * Showcase control, used by scripts/render.mjs (and by non-React code to send signals), at
 * `window[handle]` (`window.__showcase` unless showcase.config.json says otherwise). Typed here, not
 * as a global Window augmentation, so it can't clash with another tool's declarations.
 */
export type ShowcaseControl = {
  ready: boolean
  /** The shot list ends on its opening framing (seamless loop). */
  loop: boolean
  /** Showcase time and the timeline's length so far, ms. Over once t >= total. */
  status: () => { t: number; total: number }
  /** Each shot's start, effective length, and when its signal came (ms, showcase time). */
  timeline: () => { name: string; start: number; duration: number; signalAt?: number }[]
  /** When the camera lands on the first tour step, ms (see useShowcase().arrival). */
  arrival: number
  /** Restart from t = 0: the section remounts, the camera goes back to the first shot. */
  start: () => void
  /** Pose the camera for the current time (also runs on every animation frame). */
  frame: () => void
  /** A slot's story is done (same as useShowcaseCard().storyDone() inside that slot, current mount). */
  storyDone: (slotId: string) => void
  /** A named timeline moment happened (same as useShowcase().moment(name), current mount). */
  moment: (name: string) => void
}

const controlWindow = window as unknown as Record<string, ShowcaseControl | undefined>

const params = () => new URLSearchParams(window.location.search)

/** `?loop=1` / `?loop=0` overrides the plan's seamless loop (the web render sets it). Undefined: the plan decides. */
function loopFromUrl() {
  const value = params().get('loop')
  return value === null ? undefined : value !== '0' && value !== 'false'
}

/** `&debug=1`: draw every target's box with its name, and log the measured boxes. */
const debugFromUrl = () => {
  const value = params().get('debug')
  return value !== null && value !== '0' && value !== 'false'
}

/**
 * Dev route `?showcase=<id>`: films a real section as a product video. The section sits on a plane in
 * 3D; a camera glides through the showcase's shots with depth of field on the focused target, waiting
 * for each part's story. Plays once, then holds. Press R to replay.
 */
export default function Showcase({ id }: { id: string }) {
  const config = showcases[id]
  if (!config) {
    return (
      <p style={{ padding: 32, font: '14px/1.5 ui-monospace, monospace', color: '#fff', background: '#111', minHeight: '100vh', margin: 0 }}>
        Unknown showcase “{id}”. Available: {Object.keys(showcases).join(', ') || 'none yet'}
      </p>
    )
  }
  return <ShowcaseScene key={id} config={config} />
}

function ShowcaseScene({ config }: { config: ShowcaseConfig }) {
  const { Section, targets, background, tone } = config
  const playMode = config.playMode ?? 'all'
  const dofStyle = config.dofStyle ?? 'per-card'
  const storyTimeout = config.storyTimeout ?? 20_000
  const style = useMemo(() => resolveStyle(config.plan.style), [config.plan.style])
  const storyHold = config.storyHold ?? style.movement.hold
  const ease = useMemo(() => cubicBezier(...style.movement.ease), [style])
  const debug = useMemo(debugFromUrl, [])

  const [run, setRun] = useState(0)
  const [epochs, setEpochs] = useState<Record<string, number>>({})
  const [active, setActive] = useState<string | null>(null)
  const [arrival, setArrival] = useState(0)
  const [debugRects, setDebugRects] = useState<Record<string, Rect>>({})
  const runRef = useRef(0)
  const epochsRef = useRef<Record<string, number>>({})
  const activeRef = useRef<string | null>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dofRef = useRef<HTMLDivElement>(null)
  const debugLabelRef = useRef<HTMLDivElement>(null)
  const lastMask = useRef('')
  const rects = useRef<Record<string, Rect>>({})
  const shotsRef = useRef<Shot[]>([])
  const startTime = useRef<number | null>(null)
  /** Showcase time each restart shot's card restarted. */
  const restartAt = useRef(new Map<number, number>())
  /** Signal times by key (`story:<slot>`, `moment:<name>`), since the last start. */
  const signals = useRef<Record<string, number[]>>({})
  const lastShot = useRef(-1)

  const elementTargets = useMemo(() => Object.keys(targets).filter((k) => 'selector' in targets[k]), [targets])
  const dofTargets = useMemo(
    () => config.dofTargets ?? [...new Set(config.plan.tour.map((s) => s.target))].filter((k) => elementTargets.includes(k)),
    [config.dofTargets, config.plan.tour, elementTargets],
  )

  const now = useCallback(() => (startTime.current === null ? 0 : performance.now() - startTime.current), [])

  /** First time `shot`'s signal arrived (for a restart shot: after its card restarted). */
  const signalFor = useCallback((shot: Shot, i: number) => {
    if (!shot.wait) return undefined
    const from = shot.restart ? restartAt.current.get(i) : 0
    if (from === undefined) return undefined
    return signals.current[shot.wait]?.find((s) => s >= from)
  }, [])

  /** Each shot's effective length at time t: planned, or longer while it waits for its signal (+ hold). */
  const durationsAt = useCallback(
    (t: number) => {
      let start = 0
      return shotsRef.current.map((shot, i) => {
        let d = shot.duration
        if (shot.wait && startTime.current !== null) {
          const arrival = i === 0 ? 0 : shot.move
          const at = signalFor(shot, i)
          if (at !== undefined) d = Math.max(shot.minDuration, at + storyHold - start)
          else if (t >= start + arrival) d = Math.max(shot.duration, Math.min(t - start + 1, arrival + storyTimeout))
        }
        start += d
        return d
      })
    },
    [signalFor, storyHold, storyTimeout],
  )

  /** Records a signal, unless it comes from a mount that has been replaced since (stale timers). */
  const signal = useCallback(
    (key: string, from?: MountId, slotId?: string) => {
      if (startTime.current === null) return
      const stale =
        from !== undefined &&
        (from.run !== runRef.current || (slotId !== undefined && from.epoch !== undefined && from.epoch !== (epochsRef.current[slotId] ?? 0)))
      if (stale) {
        if (!navigator.webdriver) console.info(`[showcase] ignored ${key} from an earlier mount`)
        return
      }
      const t = now()
      ;(signals.current[key] ??= []).push(t)
      if (!navigator.webdriver) console.info(`[showcase] ${key} at ${(t / 1000).toFixed(2)}s`)
    },
    [now],
  )
  const storyDone = useCallback((slotId: string, from?: MountId) => signal(`story:${slotId}`, from, slotId), [signal])
  const moment = useCallback((name: string, from?: MountId) => signal(`moment:${name}`, from), [signal])

  const flat = useCallback(<T,>(read: () => T): T => {
    const world = worldRef.current
    if (!world) return read()
    const transform = world.style.transform
    world.style.transform = 'none'
    try {
      return read()
    } finally {
      world.style.transform = transform
    }
  }, [])

  const runtime = useMemo<ShowcaseRuntime>(
    () => ({ run, playing: playMode === 'all' ? 'all' : active, epochs, cards: config.cards ?? {}, storyDone, moment, flat }),
    [run, playMode, active, epochs, config.cards, storyDone, moment, flat],
  )

  // One api per mount of the section: its signals carry the mount, so a stale mount's are ignored.
  const sectionDelay = config.section?.delay
  const sectionStartAt = config.section?.startAt
  const api = useMemo<ShowcaseApi>(() => {
    const from = { run }
    return {
      storyDone: (slotId) => storyDone(slotId, from),
      moment: (name) => moment(name, from),
      flat,
      arrival,
      delay: sectionDelay === 'arrival' ? arrival : sectionDelay ?? 0,
      startAt: sectionStartAt,
    }
  }, [run, storyDone, moment, flat, arrival, sectionDelay, sectionStartAt])

  const resolve = useCallback(
    (id: string): HTMLElement | null => {
      const world = worldRef.current
      if (!world) return null
      if (id === 'section') return world
      const target = targets[id]
      if (!target || !('selector' in target)) return null
      return world.querySelectorAll<HTMLElement>(target.selector)[target.index ?? 0] ?? null
    },
    [targets],
  )

  /** Target boxes in section coordinates (camera off), then the shots. Returns the camera's arrival. */
  const measure = useCallback(() => {
    const world = worldRef.current
    if (!world) return 0
    flat(() => {
      const base = world.getBoundingClientRect()
      const next: Record<string, Rect> = { section: { x: 0, y: 0, width: base.width, height: base.height } }
      for (const [id, target] of Object.entries(targets)) {
        if ('selector' in target) {
          const r = resolve(id)?.getBoundingClientRect()
          if (r) next[id] = { x: r.left - base.left, y: r.top - base.top, width: r.width, height: r.height }
          else console.warn(`[showcase] target "${id}": nothing matches ${target.selector}`)
        } else if ('region' in target) {
          next[id] = { ...target.region }
        } else {
          const w = target.width ?? 480
          const h = target.height ?? 320
          next[id] = { x: target.point.x - w / 2, y: target.point.y - h / 2, width: w, height: h }
        }
      }
      rects.current = next
    })
    shotsRef.current = planShots(config, rects.current, { loop: loopFromUrl() })
    return arrivalTime(shotsRef.current)
  }, [config, flat, resolve, targets])

  const frame = useCallback(() => {
    const world = worldRef.current
    const viewport = viewportRef.current
    const shots = shotsRef.current
    if (!world || !viewport || !rects.current.section || !shots.length) return
    const t = now()
    const durations = durationsAt(t)
    const starts = shotStarts(durations)

    // Restart each card the moment the camera arrives on it.
    const arrived: string[] = []
    shots.forEach((shot, i) => {
      if (!shot.restart || restartAt.current.has(i) || startTime.current === null) return
      if (t < starts[i] + (i === 0 ? 0 : shot.move)) return
      restartAt.current.set(i, t)
      arrived.push(shot.restart)
    })

    const dofIds = dofStyle === 'layer' ? Object.keys(rects.current).filter((k) => k !== 'section') : dofTargets
    const { pose, shot } = poseAt(t, shots, durations, rects.current, dofIds, ease)
    if (shot !== lastShot.current) {
      lastShot.current = shot
      if (!navigator.webdriver) console.info(`[showcase] shot: ${shots[shot].name}`)
      if (debugLabelRef.current) debugLabelRef.current.textContent = `shot ${shot + 1}/${shots.length}: ${shots[shot].name}`
    }

    const current = shots[shot]
    const nextActive = playMode === 'focused' && current.restart && restartAt.current.has(shot) ? current.restart : null
    if (arrived.length || nextActive !== activeRef.current) {
      activeRef.current = nextActive
      if (arrived.length) {
        const next = { ...epochsRef.current }
        for (const id of arrived) next[id] = (next[id] ?? 0) + 1
        epochsRef.current = next
      }
      // One commit: the card remounts already playing; the one left behind stops.
      flushSync(() => {
        if (arrived.length) setEpochs(epochsRef.current)
        if (playMode === 'focused') setActive(nextActive)
      })
    }

    const width = window.innerWidth
    const height = window.innerHeight
    const s = width / FRAME.width
    const perspective = FRAME.perspective * s
    viewport.style.perspective = `${perspective}px`
    const transform =
      `translate3d(${width / 2 + pose.offsetX * s}px, ${height / 2 + pose.offsetY * s}px, 0px) ` +
      `rotateX(${pose.rotateX}deg) rotateY(${pose.rotateY}deg) rotateZ(${pose.rotateZ}deg) ` +
      `scale(${pose.zoom * s}) translate(${-pose.cx}px, ${-pose.cy}px)`
    world.style.transform = transform

    if (dofStyle === 'per-card') {
      applyPerCard(pose, dofTargets, resolve, style.blur, tone)
      return
    }

    const dof = dofRef.current
    if (!dof) return
    const strength = pose.blur * (style.blur.blur > 0 ? 1 : 0)
    if (strength < 0.001) {
      dof.style.display = 'none'
      return
    }
    const outline = blendOutlines(
      dofIds
        .filter((id) => pose.hole[id] > 0.001)
        .map((id) => ({ points: projectRect(rects.current[id], transform, perspective, width, height), weight: pose.hole[id] })),
    )
    const mask = holeMask(outline, width, height, s)
    const wash = tone === 'light' ? style.blur.wash : style.blur.dim
    dof.style.display = ''
    dof.style.backdropFilter = `blur(${(style.blur.blur * 1.5 * s * strength).toFixed(2)}px)`
    dof.style.backgroundColor = `color-mix(in srgb, ${tone === 'light' ? background : '#000'} ${(wash * strength * 100).toFixed(1)}%, transparent)`
    if (mask !== lastMask.current) {
      lastMask.current = mask
      dof.style.maskImage = mask
    }
  }, [now, durationsAt, dofStyle, dofTargets, ease, playMode, resolve, style, tone, background])

  const start = useCallback(() => {
    restartAt.current.clear()
    signals.current = {}
    lastShot.current = -1
    activeRef.current = null
    startTime.current = null
    epochsRef.current = {}
    // Plan from the current layout first, so the remounted section already knows the camera's arrival.
    const nextArrival = measure()
    runRef.current += 1
    // A fresh mount of the whole section: every run begins from the same idle state.
    flushSync(() => {
      setRun(runRef.current)
      setEpochs({})
      setArrival(nextArrival)
      if (playMode === 'focused') setActive(null)
    })
    clearPerCard(elementTargets, resolve)
    measure()
    startTime.current = performance.now()
    if (debug) {
      setDebugRects({ ...rects.current })
      console.table(Object.fromEntries(Object.entries(rects.current).map(([id, r]) => [id, roundRect(r)])))
    }
    if (!navigator.webdriver) console.info(`[showcase] camera arrives on the first tour step at ${(nextArrival / 1000).toFixed(2)}s`)
    frame()
  }, [debug, elementTargets, frame, measure, playMode, resolve])

  useEffect(() => {
    let raf = 0
    let cancelled = false
    const loop = () => {
      frame()
      raf = requestAnimationFrame(loop)
    }
    document.fonts.ready.then(() => {
      if (cancelled) return
      start()
      controlWindow[project.handle] = {
        ready: true,
        loop: shotsRef.current.at(-1)?.loopBack === true,
        status: () => {
          const t = now()
          return { t, total: durationsAt(t).reduce((a, b) => a + b, 0) }
        },
        timeline: () => {
          const durations = durationsAt(now())
          const starts = shotStarts(durations)
          return shotsRef.current.map((shot, i) => ({ name: shot.name, start: starts[i], duration: durations[i], signalAt: signalFor(shot, i) }))
        },
        arrival: arrivalTime(shotsRef.current),
        start,
        frame,
        storyDone: (slotId) => storyDone(slotId),
        moment: (name) => moment(name),
      }
      raf = requestAnimationFrame(loop)
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') start()
    }
    const onResize = () => measure()
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      delete controlWindow[project.handle]
    }
  }, [frame, measure, start, now, durationsAt, signalFor, storyDone, moment])

  return (
    <div ref={viewportRef} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background, perspectiveOrigin: '50% 50%' }}>
      <div ref={worldRef} {...{ [WORLD_ATTRIBUTE]: '' }} style={{ position: 'absolute', top: 0, left: 0, width: config.worldWidth, transformOrigin: '0 0' }}>
        <ShowcaseApiContext.Provider value={api}>
          <ShowcaseRuntimeContext.Provider value={runtime}>
            <Section key={run} />
          </ShowcaseRuntimeContext.Provider>
        </ShowcaseApiContext.Provider>
        {debug && <DebugBoxes rects={debugRects} />}
      </div>
      {/* Depth of field, layer style: one backdrop blur over the frame with a soft hole on the target. */}
      <div ref={dofRef} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', display: 'none' }} />
      {debug && <div ref={debugLabelRef} style={DEBUG_LABEL} />}
    </div>
  )
}

const roundRect = (r: Rect) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) })

const DEBUG_COLOR = '#ff2d8a'
const DEBUG_LABEL: CSSProperties = {
  position: 'absolute',
  top: 12,
  left: 12,
  padding: '4px 8px',
  font: '12px/1.4 ui-monospace, monospace',
  color: '#fff',
  background: DEBUG_COLOR,
  borderRadius: 4,
  pointerEvents: 'none',
}

/** `&debug=1`: every target's measured box, in section coordinates, moving with the camera. */
function DebugBoxes({ rects }: { rects: Record<string, Rect> }) {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {Object.entries(rects).map(([id, r]) => {
        const { x, y, width, height } = roundRect(r)
        return (
          <div key={id} style={{ position: 'absolute', left: x, top: y, width, height, outline: `2px ${id === 'section' ? 'dashed' : 'solid'} ${DEBUG_COLOR}`, outlineOffset: -1 }}>
            <span style={{ ...DEBUG_LABEL, top: 0, left: 0, borderRadius: 0, padding: '2px 6px', whiteSpace: 'nowrap' }}>
              {id} {x},{y} {width}×{height}
            </span>
          </div>
        )
      })}
    </div>
  )
}
