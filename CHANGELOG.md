# Changelog

## v1.1.1 (2026-12-01)

Docs only, no code changes.

- README: how to watch a web video (open the MP4, or `embed.html` through a local server), showing an
  interaction (it has to play by itself on the stage), making the video in one project and using it
  in another, working in a team or client repo, and the current limits (React websites only; every
  video is 16:9).
- SKILL.md: the same guidance for Claude, plus how to remove the kit from a project cleanly.

## v1.1.0 (2026-12-01)

**New: `web` output, for videos on your own website** (product pages, landing pages).

- `--preset web` makes a folder per video: AV1 (smallest files) and MP4 (plays everywhere), each at
  1920×1080 and 1280×720, a WebP poster of the first frame, `embed.html` and a React component.
- The embed loads the video only when it comes near the screen, plays it while visible, pauses it off
  screen, picks the size that fits the screen, and shows only the poster to visitors who prefer
  reduced motion.
- 60fps by default, `--fps 30` for smaller files. No audio track. Measured on the demo: a 10-second
  video is about 0.5 MB, a 20-second one 1–2 MB.

**New: seamless loop.** A stage can end on exactly the framing it opens with (`plan.loop`, or
`?loop=1`), and the web render crossfades the last half second into the first, so a looping video
never jumps. On by default for `web` (`--no-loop` to turn it off).

**Changed: the `default` preset is now called `social`.** `--preset default` still works.

Other changes:

- Docs: the web preset in `encoding.md` (formats, sizes, poster, loop, lazy loading, why not GIF),
  a "Use it on your website" guide and "How to update" in the README, and SKILL.md suggests `web` for
  websites and `social` or `x` for social media.
- New pitfall: media queries follow the browser window, not the stage width; preview in a wide window.

**Updating a project that already uses the skill:** copy `templates/stage/` over the project's
`src/stage/` (keep your `stages/` folder) and `scripts/render.mjs` over the project's copy.

## v1.0.0 (2026-11-30)

First release.

- Films a React section on a tilted 3D stage: a camera tours its parts with depth of field and waits
  for each part's animation (`storyDone`, timeline moments, or a duration).
- Camera styles from plain levels (zoom, tilt, movement, focus blur, start, path, opening and closing),
  four presets (Elegant, Bold, Showcase, Spotlight) and free-form tweaks on top.
- Frame-perfect rendering to MP4 on a controlled clock: `default` (60fps, plus an uncapped master)
  and `x` (30fps, for X).
- A demo app with a 3-card grid and a hero.
