import { useEffect, useState, type RefObject } from 'react'

/** Set on the showcase's world element: everything inside it is the filmed section. */
export const WORLD_ATTRIBUTE = 'data-ui-showcase-world'

/** True when `el` is inside a filmed section (on the showcase page). */
export function isOnShowcase(el: Element) {
  return el.closest(`[${WORLD_ATTRIBUTE}]`) !== null
}

/**
 * An IntersectionObserver for play gates ("start when it scrolls into view", "pause off screen").
 * On the website it is exactly that. On the showcase the camera's 3D zoom moves parts outside the
 * window, which would pause them mid-shot, so there everything in the section counts as in view:
 * `onChange(true)` once, never false. Returns a function that stops observing.
 *
 *   const stop = observeInView(root, (inView) => (inView ? play() : pause()), { rootMargin: '0px 0px -20% 0px' })
 */
export function observeInView(
  el: Element,
  onChange: (inView: boolean, entry?: IntersectionObserverEntry) => void,
  options?: IntersectionObserverInit,
): () => void {
  if (isOnShowcase(el)) {
    let live = true
    queueMicrotask(() => live && onChange(true))
    return () => {
      live = false
    }
  }
  const observer = new IntersectionObserver(([entry]) => onChange(entry.isIntersecting, entry), options)
  observer.observe(el)
  return () => observer.disconnect()
}

/**
 * React form of observeInView: whether `ref`'s element is in view. Always true on the showcase.
 * `once`: stays true after the first time it comes into view.
 */
export function useShowcaseInView(ref: RefObject<Element | null>, options: IntersectionObserverInit & { once?: boolean } = {}) {
  const [inView, setInView] = useState(false)
  const { once = false, root = null, rootMargin, threshold } = options
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let stop = () => {}
    stop = observeInView(
      el,
      (next) => {
        setInView(next)
        if (next && once) stop()
      },
      { root, rootMargin, threshold },
    )
    return () => stop()
  }, [ref, once, root, rootMargin, threshold])
  return inView
}
