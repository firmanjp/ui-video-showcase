# Trailer

A style of its own: hard cuts on a fixed beat, steep close-ups that never stop moving, a lens-like focus,
then one longer wide shot of the whole section. The other styles glide
one camera through the section and wait for each part's story; Trailer cuts on time, whatever the parts do.

**Best for** product UI: dashboards, web apps and app screens, where every shot shows a part of one product.
It also works on bento grids, but is less recommended there: each card tells its own story and needs more
time, so Elegant, Bold or Showcase are usually a better fit. When the user hasn't named a style, suggest by
that. When they ask for Trailer on a bento, just make it.

```ts
import { presets } from '../camera'

export const plan: ShotPlan = {
  style: { ...presets.trailer },
  tour: [
    { target: 'basic' },
    { target: 'pro', lead: 800, focus: { from: [0.5, 0.2], to: [0.5, 0.6] } },
    { target: 'team' },
  ],
}
```

It needs nothing new in the section: targets, `ShowcaseSlot`, `useShowcasePlaying()` and `readFlat` work as
in every other style. Two examples: `features-trailer` (dark cards) and `hero-trailer` (a light hero with
one timeline) in `examples/demo`.

## Contents

- How a shot works: beat, copies, `lead`
- Knobs and levels
- Focus
- Light and dark sections
- Choosing targets
- Review as a draft
- Free-form requests → config

## How a shot works

- **Beat.** Every shot lasts one beat (2.2s), the closing wide shot one second more. A signal
  (`storyDone`, `moment`) never moves a cut: the render log only prints when it came.
- **A copy per shot.** Each shot films its own fresh copy of the section, which starts at the cut. So a
  shot looks the same alone as in the whole video, and one part can be filmed twice.
- **`lead`** (ms, per step): how long before the cut that copy starts, unseen. Use it to open a shot in
  the middle of the action:
  - a card whose best moment comes 2.4s in: `lead: 800` puts it 1.6s into the shot;
  - a hero with one timeline: the illustration starts at 1.7s, so `lead: 1500`; the button appears at
    4.1s, so `lead: 3900`.
  Aim for the signal to come between 1.2s and 1.8s into the shot: late enough to see the action, early
  enough to read the result before the cut. If the part fades out or starts over soon after its signal,
  use a smaller `lead`, so the cut comes first.
- **Finding the moment.** Read the timings in the part's own code, or play the section on the website and
  time it. The render log prints a signal only when it falls inside the shot.
- **`slot`** (per step): when the target is a detail inside a card (a menu, a chart), name the card's
  `ShowcaseSlot`, so the log can report its signal: `{ target: 'menu', slot: 'pro' }`.
- **The closing wide shot** starts 3s into the section's own animation (`trailer.closeLead`), so parts
  are filled in. Looping cards can start over on camera: pick a `closeLead`,
  often a smaller one, that ends the video before that.
- `section.delay: 'arrival'` counts as 0 here: use `lead`.

## Knobs and levels

The usual knobs, with their own numbers (`LEVELS.trailer` in `<kit folder>/camera.ts`):

| Knob | Level | Numbers |
|---|---|---|
| zoom | wide / medium / close | target fills 75% / 100% / 130% of the frame (over 100%: cropped), at most 5.5× |
| tilt | subtle | rotateX 16°, rotateY 7°, rotateZ 3° |
| | medium | 25°, 11°, 5° |
| | dramatic | 34°, 15°, 7° |
| movement | calm / normal / snappy | a cut every 2.8s / 2.2s / 1.6s; snappy also slows down more within a shot |
| blur | off / soft / strong | 0 / 6px / 10px at its strongest; white fade on light sections 0 / 18% / 30% |

- `start` picks the side the first shot tilts from (`left` or `right`), then the side alternates with every
  shot. With `order: 'auto'` it also decides the order, with `path`, as in the other styles.
- `open: 'flat'` adds a wide shot at the start. `close: 'detail'` leaves out the closing wide shot.
- Factors work as usual: `tilt: ['dramatic', 0.8]`, `movement: ['normal', 1.1]`.
- `adjust` on a step changes one shot (zoom, angles, offsets). `plan.openAdjust` and `plan.closeAdjust` do
  the same for the wide shots. The closing shot fits the whole section, padding included, so a section that
  is nearly as tall as it is wide looks small in it: `closeAdjust: { zoom: 1.2 }`.

Within a shot the camera is fast at the cut, slowest in the middle, and picks up speed into the next cut.
It pushes in by about 18%, moves sideways and straightens up a little. It never stands still.

Settings only Trailer has, in `plan.trailer`:

| Setting | Default | |
|---|---|---|
| `beat` | from `movement` (2200) | ms from cut to cut. To match music: 60000 / BPM × the number of beats per shot |
| `last` | beat + 1000 (a beat with `close: 'detail'`) | length of the last shot, ms |
| `closeLead` | 3000 | how far into the section's animation the closing wide shot starts, ms |
| `edit` | | `(shots) => shots`: every field of every shot (`from`, `to`, `focus`, `duration`, `lead`…) |

`plan.edit`, `plan.loop`, `storyHold`, `dofStyle` and `dofTargets` do nothing here.

## Focus

What is as far from the camera as the focus point is one straight line across the tilted section. That
line is sharp; blur grows with the distance to it, nearer and farther alike, as with a real lens. Per step:

| `focus` | What is sharp |
|---|---|
| (left out) | the middle of the target |
| `[0.3, 0.2]` | a place on the target: `[0, 0]` is its top left, `[1, 1]` its bottom right |
| `'price'` | the middle of another target |
| `{ from: [0.5, 0.2], to: 'button', start: 400, end: 1200 }` | moves from one to the other between two times of the shot (ms) |
| `{ follow: 'cursor' }` | a target that moves by itself, measured on every frame |

- Move the focus to where the action is: along a list as its items appear, from a chart to its title.
- `sharp` on a step is half the width of the sharp band (110px by default). Raise it (200 to 260) when a
  whole paragraph has to be readable.
- `blur: 'off'` keeps everything sharp. Wide shots are always sharp.

## Light and dark sections

Set `tone` as always. **Light**: what is out of focus also fades toward white. If the scene `background` is
the section's own colour, the fade covers the whole frame; if it is another colour, only the section gets it.
**Dark**: blur only. Never add a glow or a vignette, on either.

## Choosing targets

- 4 to 7 shots. Fewer feels unfinished, more gets long: 6 beats and the wide shot are 16 seconds.
- Go for details rather than whole cards: a number, a chart, a button, three lines of a list. Use a selector
  or a `region` (`&debug=1` shows the coordinates).
- **Text that has to be read whole**, such as a headline: `close` crops its sides, so give that step
  `adjust: { zoom: 0.78 }` and `sharp: 200`.
- One thing should happen in every shot. A still part can work, but not two in a row.
- Very small targets are zoomed to at most 5.5×. Photos and video in the section are only as sharp as
  their files.

## Review as a draft

Live playback in the browser can be too heavy: each shot is a large, blurred copy of the section, so it
can stutter, or show a shot late. That says nothing about the video. With a long
`lead` on an early shot, the preview is also empty for the first seconds, while that shot's copy plays
unseen; the video starts right on the first shot. Use the preview for targets
(`&debug=1`) and order, and judge the look on a draft render:

```bash
npm run render:video -- --showcase <id> --draft            # the whole trailer, 720p, 30fps
npm run render:video -- --showcase <id> --draft --shot 3   # only the third shot
```

A draft takes about half a minute on a laptop with a GPU. After a change to one shot, render only that
shot. Show the user the draft, and render the final video when they are happy with it.

## Free-form requests → config

| The user says | Change |
|---|---|
| "faster cuts" / "slower" | `movement: 'snappy'` / `'calm'`, or `trailer: { beat: 1800 }` |
| "match it to 120 BPM" | `trailer: { beat: 2000 }` (4 beats per shot) |
| "less steep" | `tilt: 'medium'` or `['dramatic', 0.8]` |
| "I can't read the text" | that step: `sharp: 240`, or `focus` on the text; or `blur: 'soft'` |
| "the headline is cut off" | that step: `adjust: { zoom: 0.78 }` |
| "the whole page is too small at the end" | `closeAdjust: { zoom: 1.2 }` |
| "shot 2 cuts too early" | that step: a larger `lead` |
| "hold the ending longer" | `trailer: { last: 4500 }` |
| "don't show the whole page at the end" | `close: 'detail'` |
