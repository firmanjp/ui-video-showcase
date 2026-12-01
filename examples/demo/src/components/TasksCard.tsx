import { usePlay, useSteps } from '../hooks/usePlay'
import { useShowcaseCard } from '../showcase/context'

const TASKS = ['Draft the brief', 'Review designs', 'Ship to staging', 'Tell the team']

/** Tasks tick off one by one. Story: the last task is checked. */
export default function TasksCard() {
  const { ref, play } = usePlay<HTMLElement>()
  const showcase = useShowcaseCard() // null on the website
  // Story beat: the last task is checked.
  const step = useSteps(play, [400, 550, 550, 550], 1800, () => showcase?.storyDone())
  return (
    <article ref={ref} className="card">
      <ul className="card-visual tasks">
        {TASKS.map((task, i) => (
          <li key={task} data-done={step > i}>
            <span className="check" aria-hidden>
              <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
            </span>
            {task}
          </li>
        ))}
      </ul>
      <h3>Tasks</h3>
      <p>Plan the work and watch it get done.</p>
    </article>
  )
}
