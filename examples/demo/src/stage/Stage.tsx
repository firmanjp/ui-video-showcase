import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { cubicBezier, FRAME, planShots, poseAt, resolveStyle, shotStarts, type Rect } from './camera'
import { StageApiContext, StageRuntimeContext, type StageApi, type StageRuntime } from './context'
import { applyPerCard, blendOutlines, clearPerCard, holeMask, projectRect } from './depthOfField'
import { stages } from './stages'
import type { Shot, StageConfig } from './types'

declare global {
  interface Window {
    /** Stage control: used by scripts/render.mjs, and by non-React code to send signals. */
    __stage?: {
      ready: boolean
      /** The shot list ends on its opening framing (seamless loop). */
      loop: boolean
      /** Stage time and the timeline's length so far, ms. Over once t >= total. */
      status: () => { t: number; total: number }
      /** Each shot's start, effective length, and when its signal came (ms, stage time). */
      timeline: () => { name: string; start: number; duration: number; signalAt?: number }[]
      /** Restart from t = 0: the section remounts, the camera goes back to the first shot. */
      start: () => void
      /** Pose the camera for the current time (also runs on every animation frame). */
      frame: () => void
      /** A slot's story is done (same as useStageCard().storyDone() inside that slot). */
      storyDone: (slotId: string) => void
      /** A named timeline moment happened (same as useStage().moment(name)). */
      moment: (name: string) => void
    }
  }
}

/** `?loop=1` / `?loop=0` overrides the plan's seamless loop (the web render sets it). Undefined: the plan decides. */
function loopFromUrl() {
  const value = new URLSearchParams(window.location.search).get('loop')
  return value === null ? undefined : value !== '0' && value !== 'false'
}

/** The stage id from the URL (`?stage=<id>`), or null. */
export function stageIdFromUrl() {
  return new URLSearchParams(window.location.search).get('stage')
}

/**
 * Dev route `?stage=<id>`: films a real section as a product video. The section sits on a plane in 3D;
 * a camera glides through the stage's shots with depth of field on the focused target, waiting for each
 * part's story. Plays once, then holds. Press R to replay.
 */
export default function Stage({ id }: { id: string }) {
  const config = stages[id]
  if (!config) {
    return (
      <p style={{ padding: 32, font: '14px/1.5 ui-monospace, monospace', color: '#fff', background: '#111', minHeight: '100vh', margin: 0 }}>
        Unknown stage “{id}”. Available: {Object.keys(stages).join(', ') || 'none yet'}
      </p>
    )
  }
  return <StageScene key={id} config={config} />
}

function StageScene({ config }: { config: StageConfig }) {
  const { Section, targets, background, tone } = config
  const playMode = config.playMode ?? 'all'
  const dofStyle = config.dofStyle ?? 'per-card'
  const storyTimeout = config.storyTimeout ?? 20_000
  const style = useMemo(() => resolveStyle(config.plan.style), [config.plan.style])
  const storyHold = config.storyHold ?? style.movement.hold
  const ease = useMemo(() => cubicBezier(...style.movement.ease), [style])

  const [run, setRun] = useState(0)
  const [epochs, setEpochs] = useState<Record<string, number>>({})
  const [active, setActive] = useState<string | null>(null)
  const activeRef = useRef<string | null>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dofRef = useRef<HTMLDivElement>(null)
  const lastMask = useRef('')
  const rects = useRef<Record<string, Rect>>({})
  const shotsRef = useRef<Shot[]>([])
  const startTime = useRef<number | null>(null)
  /** Stage time each restart shot's card restarted. */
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

  const signal = useCallback(
    (key: string) => {
      if (startTime.current === null) return
      const t = now()
      ;(signals.current[key] ??= []).push(t)
      if (!navigator.webdriver) console.info(`[stage] ${key} at ${(t / 1000).toFixed(2)}s`)
    },
    [now],
  )
  const storyDone = useCallback((slotId: string) => signal(`story:${slotId}`), [signal])
  const moment = useCallback((name: string) => signal(`moment:${name}`), [signal])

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

  const runtime = useMemo<StageRuntime>(
    () => ({ playing: playMode === 'all' ? 'all' : active, epochs, cards: config.cards ?? {}, storyDone, moment, flat }),
    [playMode, active, epochs, config.cards, storyDone, moment, flat],
  )

  const api = useMemo<StageApi>(() => ({ storyDone, moment, flat }), [storyDone, moment, flat])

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

  /** Target boxes in section coordinates (camera off). */
  const measure = useCallback(() => {
    const world = worldRef.current
    if (!world) return
    flat(() => {
      const base = world.getBoundingClientRect()
      const next: Record<string, Rect> = { section: { x: 0, y: 0, width: base.width, height: base.height } }
      for (const [id, target] of Object.entries(targets)) {
        if ('selector' in target) {
          const r = resolve(id)?.getBoundingClientRect()
          if (r) next[id] = { x: r.left - base.left, y: r.top - base.top, width: r.width, height: r.height }
          else console.warn(`[stage] target "${id}": nothing matches ${target.selector}`)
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
      if (!navigator.webdriver) console.info(`[stage] shot: ${shots[shot].name}`)
    }

    const current = shots[shot]
    const nextActive = playMode === 'focused' && current.restart && restartAt.current.has(shot) ? current.restart : null
    if (arrived.length || nextActive !== activeRef.current) {
      activeRef.current = nextActive
      // One commit: the card remounts already playing; the one left behind stops.
      flushSync(() => {
        if (arrived.length) setEpochs((e) => ({ ...e, ...Object.fromEntries(arrived.map((id) => [id, (e[id] ?? 0) + 1])) }))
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
    // A fresh mount of the whole section: every run begins from the same idle state.
    flushSync(() => {
      setRun((r) => r + 1)
      setEpochs({})
      if (playMode === 'focused') setActive(null)
    })
    clearPerCard(elementTargets, resolve)
    measure()
    startTime.current = performance.now()
    frame()
  }, [elementTargets, frame, measure, playMode, resolve])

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
      window.__stage = {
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
        start,
        frame,
        storyDone,
        moment,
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
      delete window.__stage
    }
  }, [frame, measure, start, now, durationsAt, signalFor, storyDone, moment])

  return (
    <div ref={viewportRef} style={{ position: 'fixed', inset: 0, overflow: 'hidden', background, perspectiveOrigin: '50% 50%' }}>
      <div ref={worldRef} style={{ position: 'absolute', top: 0, left: 0, width: config.worldWidth, transformOrigin: '0 0' }}>
        <StageApiContext.Provider value={api}>
          <StageRuntimeContext.Provider value={runtime}>
            <Section key={run} />
          </StageRuntimeContext.Provider>
        </StageApiContext.Provider>
      </div>
      {/* Depth of field, layer style: one backdrop blur over the frame with a soft hole on the target. */}
      <div ref={dofRef} aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', display: 'none' }} />
    </div>
  )
}
