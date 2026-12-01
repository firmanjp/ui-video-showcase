import { useEffect, useRef } from 'react'
import { useShowcase } from '../ui-showcase/context'
import { observeInView } from '../ui-showcase/inView'
import './hero.css'

const NODES = 5
const NODE_STEP = 600
const BADGE_AT = (NODES - 1) * NODE_STEP + 3000

/**
 * The fixture hero after installing the kit: the same timeline, made showcase-aware.
 * - observeInView instead of IntersectionObserver: on the showcase the section always counts as in
 *   view (the camera zooms the node row out of the window while it films the badge).
 * - The visuals wait `useShowcase().delay` (the showcase sets 'arrival') instead of 400ms.
 * - Moments for the camera: nodes-lit (last node settled), badge-in (badge settled).
 * Off the showcase it behaves exactly as before.
 */
export default function Hero() {
  const rootRef = useRef<HTMLElement>(null)
  const showcase = useShowcase() // null on the website
  useEffect(() => {
    const root = rootRef.current!
    const row = root.querySelector<HTMLElement>('.hero-nodes')!
    const nodes = [...root.querySelectorAll<HTMLElement>('.hero-node')]
    const badge = root.querySelector<HTMLElement>('.hero-badge')!
    let clock = 0
    let last: number | undefined
    let frame: number | undefined
    let started = false
    let visible = false
    let timer: number | undefined
    const said = new Set<string>()
    const moment = (name: string, at: number) => {
      if (clock < at || said.has(name)) return
      said.add(name)
      showcase?.moment(name)
    }

    const tick = (now: number) => {
      if (last !== undefined) clock += now - last
      last = now
      nodes.forEach((node, i) => node.toggleAttribute('data-lit', clock >= i * NODE_STEP))
      badge.toggleAttribute('data-in', clock >= BADGE_AT)
      // Story beats: after each transition has settled (300ms nodes, 400ms badge).
      moment('nodes-lit', (NODES - 1) * NODE_STEP + 300)
      moment('badge-in', BADGE_AT + 400)
      frame = requestAnimationFrame(tick)
    }
    const sync = () => {
      if (started && visible && frame === undefined) {
        last = undefined
        frame = requestAnimationFrame(tick)
      } else if (!(started && visible) && frame !== undefined) {
        cancelAnimationFrame(frame)
        frame = undefined
      }
    }
    const begin = () => {
      root.setAttribute('data-started', '')
      timer = window.setTimeout(() => {
        started = true
        sync()
      }, showcase ? showcase.delay : 400)
    }

    const stopGate = observeInView(
      root,
      (inView) => {
        if (!inView) return
        stopGate()
        begin()
      },
      { rootMargin: '0px 0px -20% 0px' },
    )
    const stopView = observeInView(row, (inView) => {
      visible = inView
      sync()
    })
    return () => {
      stopGate()
      stopView()
      window.clearTimeout(timer)
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [showcase])

  return (
    <section ref={rootRef} className="hero">
      <h1 className="hero-title">Every node, secured.</h1>
      <p className="hero-sub">One network for laptops, servers and agents.</p>
      <div className="hero-nodes">
        {Array.from({ length: NODES }, (_, i) => (
          <div key={i} className="hero-node" />
        ))}
      </div>
      <div className="hero-badge">Secured</div>
    </section>
  )
}
