import { useEffect, useState } from 'react'
import { useShowcase } from '../showcase/context'

const WORDS = ['Plan', 'less.', 'Make', 'more.']

/**
 * One timeline, plays once on load: the headline word by word, then the illustration draws, then the
 * call to action appears.
 */
export default function Hero() {
  const [phase, setPhase] = useState(0)
  const showcase = useShowcase() // null on the website
  useEffect(() => {
    const at = [200, 1700, 4100]
    const timers = at.map((ms, i) => window.setTimeout(() => setPhase(i + 1), ms))
    // Showcase moments: the last word has landed (200 + 3 × 160 + 600), the illustration's dot has popped.
    timers.push(window.setTimeout(() => showcase?.moment('headline-in'), 1300))
    timers.push(window.setTimeout(() => showcase?.moment('illustration-done'), 4000))
    return () => timers.forEach(window.clearTimeout)
  }, [showcase])
  return (
    <section className="hero">
      <div className="hero-copy">
        <h1 data-in={phase >= 1}>
          {WORDS.map((w, i) => (
            <span key={w}>
              <span style={{ transitionDelay: `${i * 160}ms` }}>{w}</span>{' '}
            </span>
          ))}
        </h1>
        <p className="lede" data-in={phase >= 1}>A calm home for your team's plans, tasks and notes.</p>
        <a className="cta" href="#" data-in={phase >= 3}>
          Start free
        </a>
      </div>
      <svg className="illustration" viewBox="0 0 480 400" data-in={phase >= 2} aria-hidden>
        <rect className="draw" x="40" y="60" width="300" height="200" rx="20" pathLength={1} />
        <rect className="draw" x="140" y="140" width="300" height="200" rx="20" pathLength={1} />
        <circle className="draw" cx="110" cy="320" r="44" pathLength={1} />
        <path className="draw" d="M180 230 L240 280 L380 180" pathLength={1} />
        <circle className="dot" cx="380" cy="180" r="10" />
      </svg>
    </section>
  )
}
