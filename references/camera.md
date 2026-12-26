# Camera

These are the numbers of the gliding styles (Elegant, Bold, Showcase, Spotlight). **Trailer** uses the same
knobs with its own numbers and rules: trailer.md.

Every number lives in one place: `LEVELS` in `<kit folder>/camera.ts`. A showcase's `plan.style` picks
levels; the showcase turns them into shots once the section is measured (`planShots`). Change a level
there to change the look of every showcase that uses it; change a showcase's `style` to change one showcase.

## Knobs and levels

| Knob | Level | Numbers | Looks like |
|---|---|---|---|
| zoom | wide | target fills 50% of the frame | the part plus plenty of context |
| | medium | 68% | the part, comfortably framed |
| | close | 86% | the part fills the screen |
| | *number* | exact zoom (1 = 1 CSS px per output px at 1920 wide) | |
| tilt | subtle | rotateX 8°, rotateY 4°, rotateZ 2° | almost flat, a hint of depth |
| | medium | 14°, 7°, 4° | clearly 3D, still easy to read |
| | dramatic | 22°, 12°, 7° | steep, cinematic |
| movement | calm | glide 1.9s, hold after story 1.1s, min stay 1.8s, open 2.6s, close 4.2s, soft ease | slow and smooth |
| | normal | 1.3s, 0.8s, 1.3s, 2.0s, 3.4s | balanced |
| | snappy | 0.75s, 0.45s, 0.8s, 1.3s, 2.4s, sharp ease | quick cuts, energetic |
| blur | off | 0 | everything sharp |
| | soft | 4px, dim 25% / wash 25% | gentle focus |
| | strong | 8px, dim 45% / wash 45% | strong focus on one part |

Zoom is capped at `LEVELS.maxZoom` (2.5), so a small target (a button) never fills the screen with
pixels. Each hold also has a slow drift (zoom +2.5–5%, 14px sideways toward the next target).

### Factors: "a bit more", "a bit less"

Every knob takes `[level, factor]`:

- `tilt: ['dramatic', 0.8]` = 20% less than dramatic (angles × 0.8).
- `zoom: ['close', 0.85]` = fill 85% of close. Or an exact `zoom: 1.6`.
- `blur: ['strong', 1.3]` = 30% more blur and dim.
- `movement: ['calm', 0.8]` = speed × 0.8, so 20% slower than calm. `['snappy', 1.2]` = faster.

## Options

- `start`: `left`, `right`, `top`, `bottom`, `centre`, or a corner (`top-left`, `bottom-right`…).
  Decides the order (auto order) and the direction of the tilt: from the right mirrors rotateY and
  rotateZ; from the bottom flips rotateX.
- `path`: `in-order` (row by row, same direction), `zig-zag` (snake: each row turns back),
  `single` (only the first tour step: push in, stay, pull back; no tour).
- `open`: `flat` (start on a flat full view of the section, then glide into 3D) or `detail` (the first
  frame is already the first target, tilted).
- `close`: `flat` (pull back to the flat full view) or `detail` (end on the last target).

## Seamless loop (`plan.loop`)

For videos that play on repeat (website backgrounds, product pages). With loop on, the closing shot is
replaced by a **Loop back** shot: the camera glides back to exactly the first shot's framing (its pose
before its drift starts) and stays still for 1.2s (`LOOP.hold`). The last frame's framing equals the
first frame's, so the camera never jumps when the video restarts.

The parts themselves may be in a different state at the end than at the start (a card mid-loop vs
idle). The `web` render hides that: it crossfades the last 0.5s (`LOOP.fade`) into the first, during
the still hold, so content dissolves instead of jumping. See encoding.md.

- On by default for `--preset web` (the renderer adds `?loop=1`); `--no-loop` turns it off.
- `loop: true` in a plan turns it on for every preset; `?loop=0` / `?loop=1` in the preview URL
  overrides the plan. Preview a loop at `/?showcase=<id>&loop=1`.
- `close` is ignored while looping. `plan.edit` runs before the Loop back shot is added, so the loop
  returns to the edited first shot.
- Works with any opening: a flat open loops on the full view, a detail open loops on the first part.

## Presets

```ts
import { presets } from '../camera'
style: { ...presets.elegant, start: 'right' }
```

| Name | zoom | tilt | movement | blur | start | path | open / close | Good for |
|---|---|---|---|---|---|---|---|---|
| Elegant | medium | subtle | calm | soft | left | in-order | flat / flat | calm brands, dense content |
| Bold | close | dramatic | snappy | strong | right | zig-zag | detail / flat | launches, social clips |
| Showcase | medium | medium | normal | soft | top-left | zig-zag | flat / flat | a clear tour of every part |
| Spotlight | close | medium | calm | strong | centre | single | flat / flat | heroes, one feature |
| Trailer | close | dramatic | normal | strong | left | in-order | detail / flat | product UI: dashboards, web apps, app screens (own numbers, see trailer.md) |

## Free-form requests → config

| The user says | Change |
|---|---|
| "start bottom left" | `start: 'bottom-left'` |
| "dramatic tilt, but a bit less" | `tilt: ['dramatic', 0.8]` |
| "don't zoom in too far" | `zoom: ['close', 0.85]` or `zoom: 'medium'` |
| "slower" / "faster" | `movement: ['normal', 0.8]` / `['normal', 1.25]` |
| "less blur" | `blur: ['soft', 0.6]` or `'off'` |
| "start straight on the first card" | `open: 'detail'` |
| "end on the CTA" | put the CTA last, `order: 'as-written'`, `close: 'detail'` |
| "card 2 a bit wider" | that step: `adjust: { zoom: 0.85 }` |
| "move the framing up on the hero" | `adjust: { offsetY: 80 }` (output px, + is down) |
| "skip the opening" | `open: 'detail'` |
| anything else | `plan.edit: (shots) => …` (every field of every shot) |

Apply the smallest change that matches the request, re-preview, and say what changed in plain words.

## Planning a path

**Grids (order: 'auto').** The showcase groups targets into rows (centres within half a card height),
orders rows from the top (or bottom), and walks each row from the start side. Zig-zag turns back on
every row, so the camera never jumps across the frame. For a 2×3 grid from top-left zig-zag:
1 → 2 → 3 ↓ 6 → 5 → 4. For a single row, in-order and zig-zag are the same: change `start` to mirror it.
`centre` visits the target nearest the middle first, then outward.

Two styles of the same grid should differ in more than one knob: e.g. Elegant from the left
(flat open, subtle tilt, calm) vs Bold from the right (straight into detail, dramatic, snappy).

**Single focus (path: 'single', or a hero).** One part matters. Open flat, glide in to it, hold
for its story, pull back. For a hero with a timeline, use `order: 'as-written'` and list the parts in
the order the timeline reveals them (headline → illustration → CTA), each waiting for a moment (see
story-beats.md). Keep the tilt at subtle or medium on text-heavy heroes: steep angles hurt reading.
With `order: 'as-written'`, `start` no longer orders anything: it only picks the side the tilt comes
from (right mirrors rotateY and rotateZ, bottom flips rotateX). A flat opening means the camera lands
on the first part only after the opening and a glide (`useShowcase().arrival`: 3.3s for Showcase):
delay the timeline to match (`section: { delay: 'arrival' }`) or open on the detail. See
story-beats.md → The camera arrives later than t = 0.

**Big or tall sections.** The flat full view fits the whole section; on a very tall section that is
small. Use `open: 'detail'`, or an extra region target (e.g. the top half) as the first step.

## Shot fields (for `plan.edit`)

`name, target, move (ms), duration (planned ms, glide included), minDuration, zoom, rotateX/Y/Z (deg),
offsetX/Y (output px), focus, restart (slot id), wait ('story:<slot>' | 'moment:<name>'),
drift { zoom (fraction), x, y (px) }`.
