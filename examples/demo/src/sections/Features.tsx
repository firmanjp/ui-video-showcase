import InsightsCard from '../components/InsightsCard'
import SyncCard from '../components/SyncCard'
import TasksCard from '../components/TasksCard'
import ShowcaseSlot from '../showcase/ShowcaseSlot'

export default function Features() {
  return (
    <section className="features">
      <header>
        <p className="eyebrow">Features</p>
        <h2>Everything your team needs</h2>
      </header>
      <div className="grid">
        <ShowcaseSlot id="insights">
          <InsightsCard />
        </ShowcaseSlot>
        <ShowcaseSlot id="tasks">
          <TasksCard />
        </ShowcaseSlot>
        <ShowcaseSlot id="sync">
          <SyncCard />
        </ShowcaseSlot>
      </div>
    </section>
  )
}
