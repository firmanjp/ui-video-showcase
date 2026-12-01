import { usePlay, useSteps } from '../hooks/usePlay'
import { useShowcaseCard } from '../showcase/context'

const BARS = [38, 62, 48, 80, 66, 94]

/** Bars grow one by one. Story: the last (tallest) bar is up. */
export default function InsightsCard() {
  const { ref, play } = usePlay<HTMLElement>()
  const showcase = useShowcaseCard() // null on the website
  // Story beat: the last bar is up.
  const step = useSteps(play, [300, 260, 260, 260, 260, 260], 1800, () => showcase?.storyDone())
  return (
    <article ref={ref} className="card">
      <div className="card-visual chart">
        {BARS.map((h, i) => (
          <span key={i} className="bar" style={{ transform: `scaleY(${step > i ? h / 100 : 0.06})`, opacity: step > i ? 1 : 0.35 }} />
        ))}
      </div>
      <h3>Insights</h3>
      <p>See what moves your numbers, week by week.</p>
    </article>
  )
}
