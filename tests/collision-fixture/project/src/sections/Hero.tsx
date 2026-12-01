import { useEffect, useRef } from 'react'
import './hero.css'

const NODES = 5
const NODE_STEP = 600
const BADGE_AT = (NODES - 1) * NODE_STEP + 3000

/**
 * One timeline, like real project test #1's hero: when the section first scrolls into view the
 * header fades in; 400ms later the nodes light one by one, then the badge appears. The visuals' clock
 * only runs while the node row is on screen (it pauses off screen).
 */
export default function Hero() {
  const rootRef = useRef<HTMLElement>(null)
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

    const tick = (now: number) => {
      if (last !== undefined) clock += now - last
      last = now
      nodes.forEach((node, i) => node.toggleAttribute('data-lit', clock >= i * NODE_STEP))
      badge.toggleAttribute('data-in', clock >= BADGE_AT)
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
      }, 400)
    }

    const gate = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        gate.disconnect()
        begin()
      },
      { rootMargin: '0px 0px -20% 0px' },
    )
    gate.observe(root)
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    view.observe(row)
    return () => {
      gate.disconnect()
      view.disconnect()
      window.clearTimeout(timer)
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [])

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
