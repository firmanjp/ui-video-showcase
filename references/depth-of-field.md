# Depth of field

While the camera is on a target with `focus`, everything else goes soft. The amount comes from the
style's `blur` level (`LEVELS.blur`: off / soft 4px / strong 8px). Opening and closing flat shots
never blur. Glides blend the blur in and out.

Trailer has its own focus, a sharp line with blur growing away from it: see trailer.md. `dofStyle` and
`dofTargets` do nothing there.

## Tone: dim vs wash (`tone` in the showcase config)

- **dark** sections: unfocused parts blur and **dim** (`brightness(1 - dim)`). Dimming a dark card
  sinks it into the background.
- **light** sections: unfocused parts blur and **wash** toward the background, as opacity (the card
  fades into the section behind it). Dimming a light section turns it grey and muddy: never dim light.

Pick the tone from the section's background, not the page's.

## Style (`dofStyle`)

- **per-card** (default): each element in `dofTargets` gets its own `filter: blur() brightness()` or
  `opacity`. Crisp edges between parts, cheap. Only works for element targets (selectors). Default
  `dofTargets`: every element target in the tour. Add the header (`dofTargets: ['header', …]`) if it
  should go soft too. Never list an element together with its own parent or child: filters stack.
- **layer**: one screen-space `backdrop-filter: blur()` over the whole frame with a feathered hole on
  the focused target's projected outline (it follows the tilt). Works for **any** target, including
  regions and points, and for parts that are not separate elements. Use it for heroes and
  illustrations. The hole is grown by 40px and feathered by 20px (`HOLE_GROW`, `HOLE_SOFTNESS` in
  `depthOfField.ts`). Dark tone washes toward black, light tone toward the background colour.

## Play mode (`playMode`)

- **all** (default): every slot plays all along. The focused card restarts when the camera arrives,
  so its story starts on camera; the soft cards around it still move, which feels alive.
- **focused**: only the slot the camera is on plays (from arrival until the camera leaves); the rest
  sit idle. Use when background motion distracts, or when cards are heavy to run together.

## Things to avoid

- No vignette or other gradients added by the showcase: a dark gradient on a dark background bands in
  8-bit video. If a gradient is part of the design and bands, dither it at the source (see encoding.md).
- Shared border lines between cards: per-card blur softens them, see pitfalls.md.
- Blur on huge elements is expensive in the browser preview (not in the render): if preview stutters,
  lower the blur or use `playMode: 'focused'`.
