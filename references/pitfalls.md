# Pitfalls

## Hover is lost while screen recording → `?autoplay`

Cards that play on hover stop the moment the cursor leaves to press "stop recording", and a screen
recording shows the cursor. The stage does not use hover at all (it opens the play gate itself through
`useStagePlaying()`). For quick screen recordings outside the stage, give the play gate a dev-only
`?autoplay` flag that plays everything:

```ts
const AUTOPLAY = import.meta.env.DEV && new URLSearchParams(location.search).has('autoplay')
const stagePlaying = useStagePlaying()          // null on the website
const play = !reduceMotion && (stagePlaying ?? (AUTOPLAY || hovered))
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
`estimate` generous or make the beat deterministic on the stage.

## Use readFlat for getBoundingClientRect

On the stage the whole section sits under a 3D transform: every `getBoundingClientRect()` returns the
tilted, zoomed screen box. Code that measures (line positions, tooltips, connectors) must read with
the camera off:

```ts
const stage = useStageCard()   // or useStage()
const box = readFlat(stage, () => el.getBoundingClientRect())
```

On the website `readFlat` just runs the read. `offsetWidth`/`offsetTop` are untouched by transforms
and need no wrapper.

## Keep settings per stage

Every stage config is complete on its own: background, tone, targets, depth of field, play mode,
hold, plan. When the user asks to change one stage, change that stage's entry or shots file only:
never `LEVELS`, a preset or a shared component "for consistency", unless they ask for every stage.
Presets are spread (`{ ...presets.bold }`), so overriding a knob never changes the preset itself.
Stage-only behaviour in a component (a `startAt`, a stage-only layer) is gated on `useStageCard()` /
`useStage()` being non-null, so the website never changes.

## Render timing drift

`page.clock.runFor` rounds to whole milliseconds: stepping 1000/60 every frame would run 17ms frames,
2% fast, and the video drifts out of sync with its own story beats. The renderer steps to the rounded
cumulative time instead (16/17ms frames, never more than 0.5ms off). Don't replace it with a fixed
step. Likewise, never mix real time into a stage (`Date.now()` from before the clock was installed,
`requestIdleCallback`, real network delays): the render would not match the preview.

## A component's own loop bugs can look like stage bugs

The stage restarts cards, blurs them and runs them longer than a hover does, so it finds loop bugs the
website hides. Example: a card resets a value with an instant `set(1)` in the same tick its fade-out
finishes; the fade's last frame then writes `0` over the reset, and the part stays invisible on the
next loop. On the stage it looks like "depth of field hides my line".

Before blaming the stage, reproduce with its filters off: set the stage's `blur: 'off'` (or
`dofStyle: 'per-card'` with `dofTargets: []`), `playMode: 'all'`, and watch the card loop several times
at `?autoplay` on the website. If it fails there, fix the component (reset with an instant animation
that cancels the running one, or wait for the fade's promise before resetting).

## Shared border lines: draw them in one layer above the cards

Grids often draw their inner rules as each card's border. Per-card blur then softens a line on one
side and not the other, and dimming darkens half of it. On the stage, draw shared lines in one
overlay above the cards (absolutely positioned, `pointer-events: none`), only when `useStage()` is
non-null, and hide the cards' own borders there. The website keeps its per-card borders.

## Media queries follow the window, not the stage

The section is laid out at the stage's `worldWidth`, but CSS media queries (and `matchMedia`) still
read the browser window. In a narrow preview window a grid can switch to its mobile layout (cards
stacked), so the camera plans a different path than the render, which always uses a 1920×1080 window.
Preview in a window at least as wide as `worldWidth`. Container queries follow the stage width.

## Smaller ones

- **Fonts**: the stage waits for `document.fonts.ready` before measuring. A font that loads later
  (lazy `@font-face` on a later element) shifts layout after measuring: preload it.
- **Lazy images**: `loading="lazy"` images off-screen at measure time may never load in the render.
  Use eager loading on the stage.
- **HMR during a render**: saving a file while rendering against your dev server reloads the page and
  breaks the render. Don't edit while rendering, or render with `--serve` on a server without HMR.
- **Reduced motion**: headless Chromium does not request reduced motion; if your OS does, the preview
  may show static cards. Turn it off to preview.
- **Signal never arrives**: a shot lasting exactly `storyTimeout` (20s) in the render log. See
  story-beats.md → Timeouts.
