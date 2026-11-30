import InsightsCard from '../components/InsightsCard'
import SyncCard from '../components/SyncCard'
import TasksCard from '../components/TasksCard'
import StageSlot from '../stage/StageSlot'

export default function Features() {
  return (
    <section className="features">
      <header>
        <p className="eyebrow">Features</p>
        <h2>Everything your team needs</h2>
      </header>
      <div className="grid">
        <StageSlot id="insights">
          <InsightsCard />
        </StageSlot>
        <StageSlot id="tasks">
          <TasksCard />
        </StageSlot>
        <StageSlot id="sync">
          <SyncCard />
        </StageSlot>
      </div>
    </section>
  )
}
