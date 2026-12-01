import { useContext, useMemo, type ReactNode } from 'react'
import { ShowcaseActiveContext, ShowcaseCardContext, ShowcaseRuntimeContext } from './context'

/**
 * Wrap a card (or any part) the camera can restart and wait for. On the website it renders its
 * children unchanged: no extra DOM, no behaviour change. On the showcase, a new epoch remounts the
 * children (the card starts over) and the card can report its story done through useShowcaseCard().
 * Signals from a card that has since been remounted are ignored.
 */
export default function ShowcaseSlot({ id, children }: { id: string; children: ReactNode }) {
  const showcase = useContext(ShowcaseRuntimeContext)
  const startAt = showcase?.cards[id]?.startAt
  const epoch = showcase?.epochs[id] ?? 0
  const run = showcase?.run ?? 0
  const storyDone = showcase?.storyDone
  const moment = showcase?.moment
  const flat = showcase?.flat
  const card = useMemo(
    () =>
      storyDone && moment && flat
        ? {
            startAt,
            storyDone: () => storyDone(id, { run, epoch }),
            moment: (name: string) => moment(name, { run, epoch }),
            flat,
          }
        : null,
    [startAt, storyDone, moment, flat, id, run, epoch],
  )
  if (!showcase) return children
  return (
    <ShowcaseCardContext.Provider key={epoch} value={card}>
      <ShowcaseActiveContext.Provider value={showcase.playing === 'all' || showcase.playing === id}>{children}</ShowcaseActiveContext.Provider>
    </ShowcaseCardContext.Provider>
  )
}
