# Story beats: when the camera moves on

A shot ends when its part has said what it has to say. Each tour step has a `wait`:

| wait | Moves on | Use for |
|---|---|---|
| `'story'` | after the slot calls `storyDone()` + the hold | cards with their own loop |
| `{ moment: 'name' }` | after that moment fires + the hold | one timeline (hero) |
| `{ duration: ms }` | after ms (glide not included) | static parts, a CTA |

The hold after a signal is the movement level's `hold` (calm 1.1s, normal 0.8s, snappy 0.45s), or the
showcase's `storyHold`. A shot never ends before its `minDuration` (glide + minimum stay).

In the Trailer style shots end on the beat instead, and `lead` decides what is on camera (trailer.md).
The signals are still worth having: the render log prints when each one came.

## The storyDone contract (cards)

1. Wrap the card in the section: `<ShowcaseSlot id="pro"><PricingCard /></ShowcaseSlot>`. Off the
   showcase it renders the card unchanged.
2. List the id in the showcase's `slots` (and as a target with a selector that matches the card).
3. In the card, at the end of its story:
   ```tsx
   const showcase = useShowcaseCard()     // null on the website
   …
   if (lastItemChecked) showcase?.storyDone()
   ```
4. When the camera arrives, the slot remounts (the card starts from its idle state) and the showcase
   listens for the first `storyDone` after that. Earlier calls (from before the camera came) are
   ignored, so a looping card can call it every loop. Calls from a card that has since been remounted
   are ignored too (see Mounts below).

Non-React code: `window.__showcase.storyDone('pro')` does the same (the handle name is in
`showcase.config.json`).

### Choosing a beat per card

Pick the moment a viewer has "got it", not the end of the loop:

- a list that fills in: the last item in;
- a chart: the last bar or the line reaching its end;
- a toggle or state change: the new state settled (after its ease, not when it starts);
- a typing / streaming text: the last character in;
- a counter: the final number shown.

Call it when the motion settles, not when it starts: the hold already adds a beat. Never call it from
an exit or reset (the viewer would see the card empty). Write the beat in a comment next to the call.
Set each step's `estimate` close to the real story length (the render log prints it), so the planned
length and the drift match.

### startAt (showcase-only starting point, cards)

Some cards spend seconds on a set-up the video does not need. `cards: { pro: { startAt: 'filled' } }`
in the showcase config, read in the card as `useShowcaseCard()?.startAt`. Off the showcase it is
undefined: the website keeps its normal start.

## Timelines (heroes, one-shot sections)

A hero is one timeline: headline in, illustration draws, CTA appears. The whole section remounts when
the showcase starts, so its timeline starts at t = 0 with the camera.

```tsx
const showcase = useShowcase()   // null on the website
useEffect(() => {
  const timer = window.setTimeout(() => showcase?.moment('headline-in'), 1300)
  return () => window.clearTimeout(timer)
}, [showcase])
```

Shot list (`order: 'as-written'`):

```ts
tour: [
  { target: 'headline', wait: { moment: 'headline-in' }, estimate: 1200 },
  { target: 'illustration', wait: { moment: 'illustration-done' }, estimate: 2500 },
  { target: 'cta', wait: { duration: 1800 } },
]
```

### The camera arrives later than t = 0

With a flat opening, the camera spends the opening shot on the full section and then glides to the
first tour step. Anything the timeline does before that happens off camera, or far away. That time is
`useShowcase().arrival`, computed from the plan (opening + glide):

| Style | Opening | Glide | Arrival |
|---|---|---|---|
| Showcase (normal) | 2.0s | 1.3s | **3.3s** |
| Elegant, Spotlight (calm) | 2.6s | 1.9s | 4.5s |
| any style with `movement: 'snappy'` and a flat opening | 1.3s | 0.75s | 2.05s |
| `open: 'detail'` (e.g. Bold) | none | none | 0 |

(Speed factors scale both: `movement: ['normal', 0.8]` → 4.1s.) The showcase logs it on start:
`[showcase] camera arrives on the first tour step at 3.30s`.

In a real project (a hero whose network draws in at once, Showcase style, flat opening), the
draw was over before the camera landed on it. Two fixes, both showcase-only:

1. **Delay the timeline**: in the showcase's config,
   ```ts
   section: { delay: 'arrival' },   // or a number of ms
   ```
   and in the section, start the timeline after `useShowcase()?.delay ?? 0`:
   ```tsx
   const showcase = useShowcase()
   useEffect(() => {
     const timer = window.setTimeout(startTimeline, showcase?.delay ?? 0)  // website: 0, as before
     return () => window.clearTimeout(timer)
   }, [showcase])
   ```
   Part of the timeline can stay at t = 0: e.g. let the header text come in during the flat opening
   and delay only the illustration by `showcase.arrival` (minus a beat, so it starts as the camera
   settles). The website never sees `delay`: it keeps its own timing.
2. **Open on the detail**: `open: 'detail'` puts the first frame on the first tour step, so arrival
   is 0.

`section.startAt` works like a card's `startAt` for the whole section: `section: { startAt: 'filled' }`,
read as `useShowcase()?.startAt`.

A moment can also fire before the camera arrives (the timeline runs on its own). Then the shot stays
its minimum length and moves on. Delay the timeline, or slow the camera (`movement`); never change
the website's timing.

Without moment calls (code you can't edit), use `{ duration }` for every step.

## Mounts: clean up timers

The section mounts once when the page loads (so the showcase can measure it), then again every time
the showcase starts (`start()`, the R key, the renderer). React StrictMode adds one more mount and
unmount in development. Signals (`moment`, `storyDone`) from a mount that has been replaced are
ignored (`[showcase] ignored … from an earlier mount` in the console), so a stray timer can't end a
shot early. Still, clear every timer, interval, observer and animation in the effect's cleanup: a
timer left running in StrictMode belongs to the current mount and its signal does count, twice.

## Timeouts

If a signal never comes (a typo in the slot id, a card that never reaches its beat), the shot waits
`storyTimeout` (default 20s) after arrival and then moves on. A shot that lasts exactly 20s in the
render log means its signal never came: check the slot id, that the card is inside the slot, and that
its play gate is open on the showcase.
