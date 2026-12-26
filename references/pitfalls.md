# Pitfalls

## Hover is lost while screen recording → `?autoplay`

Cards that play on hover stop the moment the cursor leaves to press "stop recording", and a screen
recording shows the cursor. The showcase does not use hover at all (it opens the play gate itself through
`useShowcasePlaying()`). For quick screen recordings outside the showcase, give the play gate a dev-only
`?autoplay` flag that plays everything:

```ts
const AUTOPLAY = import.meta.env.DEV && new URLSearchParams(location.search).has('autoplay')
const showcasePlaying = useShowcasePlaying()          // null on the website
const play = !reduceMotion && (showcasePlaying ?? (AUTOPLAY || hovered))
```

## Motion's WAAPI vs the fake clock

The renderer freezes the document timeline and steps every animation by hand. Motion (and other
libraries) run some animations as WAAPI and pin their `startTime` to `performance.now()`, which is the
renderer's fake clock, far ahead of the frozen document timeline. Those animations would sit at a
negative `currentTime` forever (never visible). `render.mjs` treats a negative current time as "just
started" and steps from there. If an animation still doesn't show in the render but does in preview,
check whether it's started from a real-time source (a `MessageChannel`, a `fetch`, a Web Worker):
those are not on the fake clock.

## Seed Math.random

The clock does not cover `Math.random`. The renderer seeds it, so random beats (jitter, shuffles,
random names) repeat exactly in every render. The preview is not seeded: a random beat can differ
between the preview and the render. If a story beat depends on randomness, its length can too: keep
`estimate` generous or make the beat deterministic on the showcase.

## In-view gates pause under the camera → observeInView

Sections often start when they scroll into view, or pause their animations while off screen, with an
IntersectionObserver (directly, in a script, or through a library). On the showcase the camera's 3D
zoom pushes parts of the section outside the window: the observer reports them as off screen, and
the section pauses mid-shot or never starts. In a real project, a hero's network paused as soon
as the camera zoomed into its header.

On the showcase everything in the section counts as in view. Use the kit's helpers instead of a
plain IntersectionObserver; on the website they are exactly an IntersectionObserver:

```ts
import { observeInView } from '../showcase/inView'

// was: new IntersectionObserver(([e]) => (e.isIntersecting ? start() : pause()), { rootMargin: '0px 0px -20% 0px' }).observe(root)
const stop = observeInView(root, (inView) => (inView ? start() : pause()), { rootMargin: '0px 0px -20% 0px' })
// cleanup: stop()
```

In React: `const inView = useShowcaseInView(ref, { once: true })`. With Motion's `useInView`, keep it
and let the showcase decide: `const play = useShowcasePlaying() ?? inView`. `observeInView` needs no
props or context: it sees that the element is inside the showcase's world (`data-ui-showcase-world`),
so plain scripts work too.

## Use readFlat for getBoundingClientRect

On the showcase the whole section sits under a 3D transform: every `getBoundingClientRect()` returns the
tilted, zoomed screen box. Code that measures (line positions, tooltips, connectors) must read with
the camera off:

```ts
const showcase = useShowcaseCard()   // or useShowcase()
const box = readFlat(showcase, () => el.getBoundingClientRect())
```

On the website `readFlat` just runs the read. `offsetWidth`/`offsetTop` are untouched by transforms
and need no wrapper.

## Keep settings per showcase

Every showcase config is complete on its own: background, tone, targets, depth of field, play mode,
hold, plan. When the user asks to change one showcase, change that showcase's entry or shots file only:
never `LEVELS`, a preset or a shared component "for consistency", unless they ask for every showcase.
Presets are spread (`{ ...presets.bold }`), so overriding a knob never changes the preset itself.
Showcase-only behaviour in a component (a `startAt`, a showcase-only layer) is gated on `useShowcaseCard()` /
`useShowcase()` being non-null, so the website never changes.

## Render timing drift

`page.clock.runFor` rounds to whole milliseconds: stepping 1000/60 every frame would run 17ms frames,
2% fast, and the video drifts out of sync with its own story beats. The renderer steps to the rounded
cumulative time instead (16/17ms frames, never more than 0.5ms off). Don't replace it with a fixed
step. Likewise, never mix real time into a showcase (`Date.now()` from before the clock was installed,
`requestIdleCallback`, real network delays): the render would not match the preview.

## A component's own loop bugs can look like showcase bugs

The showcase restarts cards, blurs them and runs them longer than a hover does, so it finds loop bugs the
website hides. Example: a card resets a value with an instant `set(1)` in the same tick its fade-out
finishes; the fade's last frame then writes `0` over the reset, and the part stays invisible on the
next loop. On the showcase it looks like "depth of field hides my line".

Before blaming the showcase, reproduce with its filters off: set the showcase's `blur: 'off'` (or
`dofStyle: 'per-card'` with `dofTargets: []`), `playMode: 'all'`, and watch the card loop several times
at `?autoplay` on the website. If it fails there, fix the component (reset with an instant animation
that cancels the running one, or wait for the fade's promise before resetting).

## Shared border lines: draw them in one layer above the cards

Grids often draw their inner rules as each card's border. Per-card blur then softens a line on one
side and not the other, and dimming darkens half of it. On the showcase, draw shared lines in one
overlay above the cards (absolutely positioned, `pointer-events: none`), only when `useShowcase()` is
non-null, and hide the cards' own borders there. The website keeps its per-card borders.

## Media queries follow the window, not the showcase

The section is laid out at the showcase's `worldWidth`, but CSS media queries (and `matchMedia`) still
read the browser window. In a narrow preview window a grid can switch to its mobile layout (cards
stacked), so the camera plans a different path than the render, which always uses a 1920×1080 window.
Preview in a window at least as wide as `worldWidth`. Container queries follow the showcase width.

## Parts missing from single frames → captured until complete

Chrome sometimes hands over a picture before a layer that has just appeared is drawn: a line of text or a
whole card is missing for one frame. The renderer captures every frame until two pictures in a row are
the same (everything stands still meanwhile). The log says how many frames needed it. "Never came out the
same twice" means something in the section moves on real time (a `<video>`, an animated GIF, a Web
Worker): the render goes on, but check that part in the video.

## `deviceScaleFactor` alone doesn't give 2x captures

With current Playwright and Chromium, `Page.captureScreenshot` returns 1920×1080 pictures on a page with
`deviceScaleFactor: 2`: the video is sharp enough to go unnoticed, but thin lines and small text are softer.
A `clip` with `scale: 2` gives 3840×2160, but quietly sets the page's `devicePixelRatio` back to 1. The
renderer starts the browser with `--force-device-scale-factor=2` instead, in a window that is 1920×1080
inside, and stops if the first frame doesn't have the right size.

## Soft shadows are cut short in close-ups

Chrome stops growing a `box-shadow` at 128 captured px of deviation. The deviation is half the CSS blur, times
the camera's zoom, times 2 (the 2x capture): with a zoom of 3, everything softer than `43px` of blur comes out
smaller and harder than on the website. The live preview has the same limit, in the pixels of your screen, so it
can look different from the video.

The renderer handles it on every frame, for any element and for `::before` / `::after`: it draws the shadow
as a picture in the element's `border-image`, which doesn't touch the layout or the DOM. Hairline borders are drawn
as an `outline` meanwhile. Shadows below the limit are left alone.

It can't do that for these, so the render names them at the end, like `div.card (inset shadow)`:

- `inset` shadows and `text-shadow`,
- elements with different borders on each side, a border that isn't solid, or a border and an `outline`,
- elements that already have a `border-image`, inline elements, and tables with collapsed borders.

The workaround: draw that one shadow as its own element behind the box, with `filter: blur()`. Its limit is
532px, four times as much. Half of the shadow's blur goes in the filter, and its offset in `inset`:

```tsx
// was: boxShadow: '0 24px 96px rgb(0 0 0 / 0.3)'
<div style={{ position: 'relative', isolation: 'isolate' }}>
  <div aria-hidden style={{ position: 'absolute', inset: '24px 0 -24px', zIndex: -1, borderRadius: 16, background: 'rgb(0 0 0 / 0.3)', filter: 'blur(48px)' }} />
  <Card />
</div>
```

If the card is see-through, the shadow shows under it: a `box-shadow` doesn't. Do it on the showcase only
(`useShowcase()` non-null), so the website never changes. A small difference may also be fine: compare first.

## Trailer previews stutter

Normal: every shot is a large, blurred copy of the section. Judge a trailer on a draft render (trailer.md).

## Smaller ones

- **Fonts**: the showcase lays the section out, then waits for `document.fonts.ready` before measuring, and
  the renderer waits (up to 5s) for a font first used on a later frame. Such a font still shifts the
  layout after measuring: preload it. "A font did not load within 5s" in the log: check the font's address.
- **Lazy images**: `loading="lazy"` images off-screen at measure time may never load in the render.
  Use eager loading on the showcase.
- **HMR during a render**: saving a file while rendering against your dev server reloads the page and
  breaks the render. Don't edit while rendering, or render with `--serve` on a server without HMR.
- **Reduced motion**: headless Chromium does not request reduced motion; if your OS does, the preview
  may show static cards. Turn it off to preview.
- **Region coordinates**: open `?showcase=<id>&debug=1`. Every target's box is drawn on the
  section with its name and `x,y width×height` (section coordinates, the ones `region` and `point`
  take), the measured boxes are logged as a table, and the current shot's name is shown top left.
- **Signal never arrives**: a shot lasting exactly `storyTimeout` (20s) in the render log. See
  story-beats.md → Timeouts.
