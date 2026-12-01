import { useEffect, useRef, useState } from 'react'
import { useShowcasePlaying } from '../showcase/context'

/** Dev only: `?autoplay` plays every card, without hover (for screen recordings). */
const AUTOPLAY = import.meta.env.DEV && new URLSearchParams(window.location.search).has('autoplay')

/** Play gate for cards: plays while hovered (or always with ?autoplay). On the showcase, the showcase decides. */
export function usePlay<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const enter = () => setHovered(true)
    const leave = () => setHovered(false)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])
  const showcasePlaying = useShowcasePlaying() // null on the website
  return { ref, play: showcasePlaying ?? (AUTOPLAY || hovered) }
}

/**
 * Steps through `delays` (ms before each step) while `play` is true: step goes 0 → delays.length.
 * After the last step it waits `rest` ms, resets to 0 and loops. `onDone` runs when the last step is in.
 */
export function useSteps(play: boolean, delays: number[], rest: number, onDone?: () => void) {
  const [step, setStep] = useState(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (!play) {
      setStep(0)
      return
    }
    let timer = 0
    let i = 0
    const next = () => {
      if (i < delays.length) {
        timer = window.setTimeout(() => {
          i += 1
          setStep(i)
          if (i === delays.length) done.current?.()
          next()
        }, delays[i])
      } else {
        timer = window.setTimeout(() => {
          i = 0
          setStep(0)
          next()
        }, rest)
      }
    }
    next()
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play])
  return step
}
