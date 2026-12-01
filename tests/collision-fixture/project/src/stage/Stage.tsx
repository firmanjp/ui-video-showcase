import { useEffect } from 'react'

declare global {
  interface Window {
    /** The project's own stage control (a different shape from the kit's). */
    __stage?: { ready: boolean; start: () => void; frame: () => void; status: () => { t: number; total: number } }
  }
}

/** The project's own stage, at `?stage=<id>`. Stands in for an existing tool with the same names. */
export default function Stage({ id }: { id: string }) {
  useEffect(() => {
    window.__stage = { ready: true, start: () => {}, frame: () => {}, status: () => ({ t: 0, total: 0 }) }
    return () => {
      delete window.__stage
    }
  }, [])
  return <p data-project-stage>Project stage: {id}</p>
}
