import { usePlay, useSteps } from '../hooks/usePlay'
import { useShowcaseCard } from '../showcase/context'

const R = 46
const C = 2 * Math.PI * R

/** A ring fills in four pushes, then shows "Synced". Story: the "Synced" label is in. */
export default function SyncCard() {
  const { ref, play } = usePlay<HTMLElement>()
  const showcase = useShowcaseCard() // null on the website
  // Story beat: "Synced" is in.
  const step = useSteps(play, [300, 450, 450, 450, 500], 1800, () => showcase?.storyDone())
  const progress = Math.min(step, 4) / 4
  return (
    <article ref={ref} className="card">
      <div className="card-visual sync">
        <svg viewBox="0 0 120 120" className="ring">
          <circle cx="60" cy="60" r={R} className="ring-track" />
          <circle cx="60" cy="60" r={R} className="ring-fill" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - progress) }} />
        </svg>
        <span className="sync-label" data-done={step >= 5}>
          {step >= 5 ? 'Synced' : `${Math.round(progress * 100)}%`}
        </span>
      </div>
      <h3>Sync</h3>
      <p>Every device up to date, in seconds.</p>
    </article>
  )
}
