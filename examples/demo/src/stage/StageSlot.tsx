import { useContext, useMemo, type ReactNode } from 'react'
import { StageActiveContext, StageCardContext, StageRuntimeContext } from './context'

/**
 * Wrap a card (or any part) the camera can restart and wait for. On the website it renders its
 * children unchanged: no extra DOM, no behaviour change. On the stage, a new epoch remounts the
 * children (the card starts over) and the card can report its story done through useStageCard().
 */
export default function StageSlot({ id, children }: { id: string; children: ReactNode }) {
  const stage = useContext(StageRuntimeContext)
  const startAt = stage?.cards[id]?.startAt
  const storyDone = stage?.storyDone
  const moment = stage?.moment
  const flat = stage?.flat
  const card = useMemo(
    () => (storyDone && moment && flat ? { startAt, storyDone: () => storyDone(id), moment, flat } : null),
    [startAt, storyDone, moment, flat, id],
  )
  if (!stage) return children
  return (
    <StageCardContext.Provider key={stage.epochs[id] ?? 0} value={card}>
      <StageActiveContext.Provider value={stage.playing === 'all' || stage.playing === id}>{children}</StageActiveContext.Provider>
    </StageCardContext.Provider>
  )
}
