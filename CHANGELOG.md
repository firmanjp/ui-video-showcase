# Changelog

## v2.2.0 (2026-12-26)

**New: smooth gradients.** Soft gradients, shadows and the fade toward white could show faint steps (banding),
because video has few colour steps. Every final video is now smoothed in 16 bits, with a fine, still noise
that hides the steps that are left. Text and edges stay as sharp as they were. Drafts are not smoothed, to stay
quick.

**New: soft shadows keep their size in close-ups.** Chrome stops growing a shadow's blur at 128 pixels of the
4K picture, so a very soft shadow came out too small when the camera was close. The renderer now draws those
shadows itself, for any element, without changing your section. The few it can't draw are named at the end of the
render, with what to do in `references/pitfalls.md`.

**New: a 2560×1440 master.** `--1440p` makes the master of the `social` preset 2560×1440 at 60fps
(`<id>-master-1440p.mp4`). 1920×1080 stays the default.

**Changed: rendering**

- The browser runs in a real window of the video's size at 2x, instead of a page that only acts like one. The page
  can't be switched back and forth for each picture any more.
- Pictures that didn't load are named at the end of the render.
- Files are about 40% larger, because of the fine noise (6 MB instead of 4 for a 10-second trailer). Render
  times stay about the same; encoding for `web` takes longer.

Framing, timing and look stay the same in every style. To update a project, update the skill, then ask Claude in
the project: *"Update the video showcase kit in this project."*

## v2.1.0 (2026-12-26)

**New: the Trailer style.** Hard cuts on a fixed beat (2.2s by default, or match it to your music), steep
close-ups and one longer wide shot at the end. The camera never stops: fast, slow, fast within every
shot. The angle switches sides with each shot. The focus works like a lens: one sharp line, with blur
growing gradually away from it, and it can move during a shot. Light sections also fade toward white;
there is no glow or vignette. Works for card grids and heroes, on light and dark sections, with the
sections as they are: `style: { ...presets.trailer }`. Best for product UI (dashboards, web apps, app
screens); for bento grids, Elegant, Bold or Showcase are usually a better fit. How to use it: `references/trailer.md`.

**New: drafts.** `render.mjs --draft` makes a quick 1280×720, 30fps video, and `--shot <n>` renders one
shot only. Review Trailer videos as a draft: live playback in the browser can be too heavy.

**Fixed: videos were captured at 1x, not 2x.** With current Playwright and Chromium, `deviceScaleFactor: 2`
no longer makes the captures larger, so every video was made from 1920×1080 pictures instead of
3840×2160. Thin lines and small text are now sharper. The renderer checks the size of the first frame.

**Changed: rendering**

- Every frame is captured until two pictures in a row are the same, so a frame never misses a part that
  the browser hadn't drawn yet.
- A frame waits for a font that is still loading (from Google Fonts, for example), so stand-in letters never
  end up in the video.
- It draws on the GPU when it can: with Playwright's own full Chromium, else an installed Chrome.
  `--software` turns it off.
- Trailers are filmed one shot, and one page, at a time, to save memory.
- Rendering takes longer than in v2.0.0: four times the pixels, captured at least twice.

Elegant, Bold, Showcase and Spotlight keep their look, lengths and shot timings.

The demo has two trailers: `/?showcase=features-trailer` (dark) and `/?showcase=hero-trailer` (light).

To update a project, update the skill, then ask Claude in the project: *"Update the video showcase kit in this
project."* (It runs the install script again.) The kit and `render.mjs` are replaced, your shot lists are kept.
The script now lists the files it replaces, so changes you made to the kit itself aren't lost unnoticed.

## v2.0.0 (2026-12-01)

Fixes from the first real-project test (a hero in an existing app that already had its own video
tool). The kit is renamed, installs next to whatever a project already has, and heroes can start
their animation when the camera arrives.

**Renamed: "stage" is now "showcase", everywhere.** Folder `src/showcase/`, URL `?showcase=<id>`,
`<Showcase>`, `<ShowcaseSlot>`, `useShowcase()`, `useShowcaseCard()`, `useShowcasePlaying()`,
`defineShowcases`, `render.mjs --showcase <id>`. The control object is `window.__showcase`, typed
locally: the kit no longer adds a global `Window` type (that broke the build of a project that
declared its own `Window.__stage`).

**New: an install script that checks first.** `node <skill>/scripts/install.mjs` looks at the project
before writing anything. If the kit folder, URL parameter, window handle, render script or npm script
is already taken, it picks a free one (e.g. `src/ui-showcase/`, `?ui-showcase=`, `render:showcase`)
and says so. All of them go in one file, `showcase.config.json`, read by the kit and by `render.mjs`
(`--param` and `--config` override it). It never replaces an existing file, and it reuses the
project's `playwright` and `ffmpeg-static`, printing an install command only for what is missing, at
a matching version.

**New: videos are never overwritten.** They go to `recordings/showcase/`. If a file is already there,
`render.mjs` asks in a terminal and stops elsewhere; `--overwrite` replaces, `--name` keeps both.

**New: heroes can start when the camera arrives.** `useShowcase().arrival` is when the camera lands on
the first part (opening + glide: 3.3s for Showcase, 4.5s for Elegant, 0 when it opens on the detail).
A showcase's `section: { delay: 'arrival' }` (or ms) comes to the section as `useShowcase().delay`;
`section.startAt` works like a card's `startAt`. (story-beats.md used to suggest reading a delay from
`useStage()`, which had none.)

**New: in-view helpers.** `observeInView` and `useShowcaseInView` are an IntersectionObserver on the
website; on the showcase everything in the section counts as in view, so sections that pause off
screen don't pause when the camera zooms parts out of the window.

**New: debug view.** `?showcase=<id>&debug=1` draws every target's box with its name and
coordinates, logs the boxes, and shows the current shot.

Also:

- Signals from a replaced mount are ignored (the section mounts once before the showcase starts and
  again at every start); story-beats.md says to clear timers on unmount.
- An id used twice in `defineShowcases` stops with an error naming it.
- `render.mjs` checks for Playwright 1.45 or later (its fake clock).
- The example shot list is no longer copied into projects (`templates/example.shots.ts`).
- SKILL.md: for heroes (`order: 'as-written'`) Claude no longer asks where the camera starts; the
  entry-file snippet keeps `StrictMode`, shows its imports, and how to sit next to existing routes.
- A collision test, `node tests/collisions.mjs`: installs into a project that already has
  `src/stage/`, `?stage=`, a global `Window.__stage`, `src/showcase/`, videos and pinned packages,
  then films a hero with a delayed timeline.
- Same videos as v1.1.1: all nine demo renders (3 showcases × social, x, web) have the same length and
  shot timeline, and differ from v1.1.1 only as much as two v1.1.1 renders differ from each other
  (sub-visible pixel noise, PSNR 52 dB or more; signal times within 10ms).

### Upgrading from 1.x

Your v1 files keep working until you switch; v2 installs next to them.

1. Update the skill (`git pull`), then in the project run `node ~/.claude/skills/ui-video-showcase/scripts/install.mjs`.
   It leaves `src/stage/` and the old `scripts/render.mjs` alone (so it may pick
   `scripts/render-showcase.mjs` and `render:showcase`).
2. Move your shot lists from `src/stage/stages/` to `src/showcase/showcases/`, and register them in
   `showcases/index.ts` with `defineShowcases({ … })` instead of `stages: Record<string, StageConfig>`.
3. In your sections, rename: `StageSlot` → `ShowcaseSlot`, `useStage` → `useShowcase`,
   `useStageCard` → `useShowcaseCard`, `useStagePlaying` → `useShowcasePlaying`, and import from the
   new folder.
4. Replace the `?stage=` route in your entry file with the one in SKILL.md (step 1.4).
5. Delete `src/stage/` and the old `scripts/render.mjs`. Rename `render:showcase` back to
   `render:video` in `package.json` and `showcase.config.json` if you like.

Preview links are now `?showcase=<id>`, renders go to `recordings/showcase/`, and `--stage <id>` still
works in `render.mjs`. Or ask Claude: *"Upgrade the video showcase kit to version 2."*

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
