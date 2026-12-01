---
name: ui-video-showcase
description: Turn a section of a React website into a cinematic product video (MP4). The real section sits on a tilted 3D plane, a camera glides from part to part with depth of field, waits for each part's animation to finish, and renders frame-perfect at 1080p. Use when the user asks for a product video, showcase video, promo clip, social video or launch video of their UI, wants to "record my section", "make a video of my hero / pricing / features / bento grid", or wants to film, animate a camera over, or export an MP4 of a page section.
---

# UI video showcase

Films a real React section: no screen recording, no video editor. The section is rendered on a stage
(`/?stage=<id>`, dev only), a camera tours its parts, and `render.mjs` captures it frame by frame on a
fake clock, so the video is smooth and identical every time.

Skill folder: the folder this file is in (usually `~/.claude/skills/ui-video-showcase`), called `SKILL_DIR` below.

## Requirements

- A React project (Vite, Next.js, CRA…) with a dev server. Node.js 18+.
- In the project: `npm install -D playwright ffmpeg-static` and `npx playwright install chromium`.

## Workflow

### 1. Install the stage kit (once per project)

1. Copy `SKILL_DIR/templates/stage/` to the project's `src/stage/`, and `SKILL_DIR/scripts/render.mjs`
   to `scripts/render.mjs`. Add `"render:video": "node scripts/render.mjs"` to package.json scripts.
2. Add the dev-only route at the app's entry, so the stage never ships to production:
   ```tsx
   const stageId = import.meta.env.DEV ? new URLSearchParams(location.search).get('stage') : null
   const Stage = lazy(() => import('./stage/Stage'))
   root.render(stageId ? <Suspense><Stage id={stageId} /></Suspense> : <App />)
   ```
   Next.js: a dev-only client page (`'use client'`, render `<Stage>` from `useEffect` state) instead.
3. Add `recordings/` to `.gitignore`.

### 2. Choose targets and moments

Read the section. Decide what the camera visits and when it moves on
(details: `references/story-beats.md`):

- Card grids: wrap each card in `<StageSlot id="…">` and call `useStageCard()?.storyDone()` at the end
  of the card's story. Off the stage both are no-ops.
- One timeline (hero): call `useStage()?.moment('headline-in')` at key moments, or hold by duration.
- Targets can be any element (selector), a region, or a point: see `templates/stage/types.ts` → `Target`.
- If the section's animations only play on hover or in view, make its play gate honour
  `useStagePlaying()` (null on the website). See `references/pitfalls.md`.

### 3. Choose a camera style — ask first

Before writing a shot list, ask the user for a style and where to start, or propose one that suits
the layout (e.g. "a 3-card row: Elegant from the left, or Bold from the right straight into the
detail?"). Use the presets' plain names. Then refine from their feedback.

- Presets: Elegant, Bold, Showcase, Spotlight (`presets` in `templates/stage/camera.ts`).
- Knobs: zoom (wide/medium/close), tilt (subtle/medium/dramatic), movement (calm/normal/snappy),
  blur (off/soft/strong), start (left/right/top/bottom/centre or a corner), path
  (in-order/zig-zag/single), open and close (flat/detail).
- Free-form always works on top: "dramatic tilt but a bit less" → `tilt: ['dramatic', 0.8]`;
  "don't zoom in too far" → `zoom: ['close', 0.85]`; "start bottom left" → `start: 'bottom-left'`;
  one shot only → that step's `adjust`; anything else → `plan.edit`.

All numbers and how to plan a path: `references/camera.md`. Depth of field: `references/depth-of-field.md`.

### 4. Write the shot list

Create `src/stage/stages/<id>.shots.ts` (copy `example.shots.ts`) and register the stage in
`src/stage/stages/index.ts`: Section, background, tone (dark/light), worldWidth, targets, slots, plan.
Every setting is per stage: never change a shared file to fix one stage.

### 5. Preview

Run the dev server and open `http://localhost:<port>/?stage=<id>` (a 16:9 window looks like the
video). The console logs each shot and signal. Press R to replay. Check every target resolves
(a warning names any selector that matches nothing).

### 6. Render

Pick the preset from where the video will be shown; if the user hasn't said, ask:

- **Social media** (LinkedIn, Instagram, YouTube, Slack, decks): `social`; for **X**: `x`.
- **Their own website** (product page, landing page, docs): suggest `web`. It loops seamlessly by
  default (`--no-loop` to turn off), `--fps 30` for smaller files.

```bash
npm run render:video -- --stage <id>                  # social, 60fps: recordings/<id>.mp4 + <id>-master.mp4
npm run render:video -- --stage <id> --preset x       # 30fps for X: recordings/<id>-x.mp4
npm run render:video -- --stage <id> --preset web     # recordings/<id>-web/: AV1 + MP4, 1080p + 720p, posters, embed
```

The dev server must be running (or add `--serve "npm run dev"`); pass `--url` if it is not on
`http://localhost:5173/`. The log prints each shot's real length and when its signal came: use it to
tune `estimate` values. Presets and platforms: `references/encoding.md`. Tell the user where the
files are. If something looks wrong, read `references/pitfalls.md` before changing the stage.

For `web`, preview the loop first at `/?stage=<id>&loop=1`. After rendering, offer to place the
video on their site: copy the `<id>-web` folder into the public folder and use the generated
`<Id>Video.tsx` (React), or the `<video>` + `<script>` from `embed.html`.
