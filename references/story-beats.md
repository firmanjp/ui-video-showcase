# Story beats: when the camera moves on

A shot ends when its part has said what it has to say. Each tour step has a `wait`:

| wait | Moves on | Use for |
|---|---|---|
| `'story'` | after the slot calls `storyDone()` + the hold | cards with their own loop |
| `{ moment: 'name' }` | after that moment fires + the hold | one timeline (hero) |
| `{ duration: ms }` | after ms (glide not included) | static parts, a CTA |

The hold after a signal is the movement level's `hold` (calm 1.1s, normal 0.8s, snappy 0.45s), or the
stage's `storyHold`. A shot never ends before its `minDuration` (glide + minimum stay).

## The storyDone contract (cards)

1. Wrap the card in the section: `<StageSlot id="pro"><PricingCard /></StageSlot>`. Off the stage it
   renders the card unchanged.
2. List the id in the stage's `slots` (and as a target with a selector that matches the card).
3. In the card, at the end of its story:
   ```tsx
   const stage = useStageCard()          // null on the website
   …
   if (lastItemChecked) stage?.storyDone()
   ```
4. When the camera arrives, the slot remounts (the card starts from its idle state) and the stage
   listens for the first `storyDone` after that. Earlier calls (from before the camera came) are ignored,
   so a looping card can call it every loop.

Non-React pages (later): `window.__stage.storyDone('pro')` does the same.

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

### startAt (stage-only starting point)

Some cards spend seconds on a set-up the video does not need. `cards: { pro: { startAt: 'filled' } }`
in the stage config, read in the card as `useStageCard()?.startAt`. Off the stage it is undefined:
the website keeps its normal start.

## Timelines (heroes, one-shot sections)

A hero is one timeline: headline in, illustration draws, CTA appears. The whole section remounts when
the stage starts, so its timeline starts at t = 0 with the camera.

```tsx
const stage = useStage()   // null on the website
useEffect(() => { if (headlineVisible) stage?.moment('headline-in') }, [headlineVisible])
```

Shot list (`order: 'as-written'`):

```ts
tour: [
  { target: 'headline', wait: { moment: 'headline-in' }, estimate: 1200 },
  { target: 'illustration', wait: { moment: 'illustration-done' }, estimate: 2500 },
  { target: 'cta', wait: { duration: 1800 } },
]
```

A moment can fire before the camera arrives (the timeline runs on its own). Then the shot stays its
minimum length and moves on. If moments come too early for the camera, slow the camera
(`movement`) or start the timeline later on the stage only (a `startAt`-style delay read from
`useStage()`), never change the website's timing.

Without moment calls (code you can't edit), use `{ duration }` for every step.

## Timeouts

If a signal never comes (a typo in the slot id, a card that never reaches its beat), the shot waits
`storyTimeout` (default 20s) after arrival and then moves on. A shot that lasts exactly 20s in the
render log means its signal never came: check the slot id, that the card is inside the slot, and that
its play gate is open on the stage.
