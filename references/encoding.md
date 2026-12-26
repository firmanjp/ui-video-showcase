# Encoding

`render.mjs` captures at 3840×2160 (2x, checked on the first frame; a draft captures at 1x) and downscales
once to 1920×1080 with lanczos (or 2560×1440, see `--1440p`). Every frame is captured until two pictures in a row
are the same. Final videos are smoothed, so gradients have no steps (see "Smooth gradients"). `social` and `x` encode H.264 with libx264 `-preset slow -tune film -aq-mode 3`, `yuv420p`,
`+faststart` (plays before it has fully downloaded). `web` first writes a lossless 1080p master, then
encodes AV1 and H.264 from it (see below). Encoding uses `ffmpeg-static`, so nothing else to install.

Files go to `recordings/showcase/` (`out` in `showcase.config.json`, or `--out`). An existing file is
never replaced without a yes: in a terminal `render.mjs` asks, elsewhere it stops and lists the files.
`--overwrite` replaces them; `--name <file>` writes new ones next to them.

| Preset | For | Files |
|---|---|---|
| `social` (alias `default`) | LinkedIn, Instagram, YouTube, Slack, decks | `<id>.mp4`, `<id>-master.mp4` |
| `x` | X (Twitter) | `<id>-x.mp4` |
| `web` | your own website | `<id>-web/` folder: AV1 + MP4 × 2 sizes, posters, embed |

## Drafts and single shots

| Option | Makes |
|---|---|
| `--draft` | `<id>-draft.mp4`: 1280×720, 30fps, CRF 16. Replaces the last draft without asking |
| `--shot <n>` | only that shot, from 1: `<id>-shot<n>.mp4` (not with `web`) |
| `--draft --shot <n>` | `<id>-shot<n>-draft.mp4`, the quickest check |

Both work for every style, and are the way to review a Trailer (trailer.md). In the gliding styles the
earlier shots still play (uncaptured), because their signals decide when a shot starts. In a Trailer each
shot is filmed on a page of its own, one page at a time, so nothing else has to play.

## GPU

`render.mjs` draws on the GPU when it can and says so on its first line. It tries Playwright's own full
Chromium, then an installed Chrome; if neither has a GPU to use, it draws on the processor, which gives
the same picture but takes much longer with a lot of blur (Trailer, or the `layer` depth of field).
`npx playwright install chromium` installs the browser that can use the GPU. `--software` forces the
processor, for example if the GPU gives a wrong picture.

## Colours

Trailer videos say their colours explicitly (BT.709, with the sRGB transfer the browser drew in), so players
show what the browser showed. The other styles encode as they always have.

## Presets

### `social` (60fps): LinkedIn, Instagram, YouTube, Slack, decks

(`default` still works as an old name for `social`.)

One capture, two files:

| File | Settings | For |
|---|---|---|
| `<id>.mp4` | CRF 14, High profile level 4.2, `-maxrate 50M -bufsize 62.5M` | uploading: fully within level 4.2, so platforms accept it as is |
| `<id>-master.mp4` | CRF 14, uncapped | archive, editing in a video editor, re-encoding later |
| `<id>-master-1440p.mp4` | with `--1440p`, in place of the 1080p master: 2560×1440, CRF 14, uncapped | large screens, editing with room to crop |

### `x` (30fps): X (Twitter)

`<id>-x.mp4`: CRF 16, High profile level 4.1, `-maxrate 25M -bufsize 25M`, a keyframe every second
(`-g 30`), no audio. X re-encodes every upload and handles 30fps at 1080p best; sending it what it
wants avoids a second, blurrier encode.

### `web` (60fps, or `--fps 30`): videos on your own website

For product pages and landing pages: small files that autoplay muted, loop, and load only when needed.
Pick `social` / `x` for uploading to platforms (they re-encode), `web` for files you host yourself.

```bash
npm run render:video -- --showcase hero --preset web            # 60fps, seamless loop
npm run render:video -- --showcase hero --preset web --fps 30   # ~20% smaller
npm run render:video -- --showcase hero --preset web --no-loop  # plays the close shot instead
```

Output: one folder per render, `recordings/showcase/<id>-web/`:

| File | What |
|---|---|
| `<id>-1080.webm`, `<id>-720.webm` | AV1, 10-bit, SVT-AV1 preset 10, CRF 30 (1080) / 29 (720) |
| `<id>-1080.mp4`, `<id>-720.mp4` | H.264 High, 8-bit `yuv420p`, CRF 22 / 21, `+faststart`, capped at 6M / 4M |
| `<id>-poster-1080.webp`, `<id>-poster-720.webp` | the video's first frame, WebP quality 90 |
| `embed.html` | the snippet below in a page, to copy from or open |
| `<Id>Video.tsx` | the same as a React component |

All videos: no audio track (a silent showcase needs none: smaller files, and nothing for players to offer to unmute),
a keyframe every 2 seconds (`-g 120` at 60fps: quick seeking, and the loop restarts on a keyframe).
The numbers live in `WEB` at the top of `render.mjs`.

**Why two formats.** AV1 gives the smallest file at the same quality and plays in Chrome, Edge,
Firefox and Safari on devices with AV1 hardware (iPhone 15 Pro and later, M3 Macs and later).
Everything else plays H.264, which every browser supports. The `<source>` order makes each browser
take the first one it can play. 10-bit AV1 also keeps dark gradients smoother than 8-bit.

**Why two sizes.** A video shown 640px wide on a phone doesn't need 1920 pixels. The embed picks the
1080p files when the video is drawn wider than 1280 device pixels (e.g. 700 CSS px on a 2× screen),
else 720p.

**Poster.** The first frame as WebP (10–30 KB), shown until the video plays, so there's never an
empty or black box. With reduced motion it's all that shows.

**Loop.** On by default: the shot list ends on the opening framing (the showcase's Loop back shot, see
camera.md), and the last 0.5s crossfades into the first frames, ending fully on them, so content that
changed during the video dissolves instead of jumping. Measured on the demo, the step across the
loop point is the size of an ordinary frame step (SSIM 0.993–0.997 vs 0.994–0.999 around it).
Chrome's own `loop` pauses 2–3 frames when it jumps back (any format); the camera is still at that
moment, so it doesn't show. Safari loops without a pause.

**Lazy loading.** `preload="none"` and no `src` until the video is within 400px of the screen
(IntersectionObserver), then it loads; it plays only while on screen and pauses when scrolled away.
A page with five videos costs five posters until the visitor scrolls. With
`prefers-reduced-motion: reduce`, the video never loads: only the poster shows.

**Why not GIF.** GIF has 256 colours per frame (gradients band, text dithers), no real compression
between frames, and no lazy loading or pausing. The demo grid as a 480px, 12fps GIF is 3.2 MB; the
same video at 1280×720, 60fps, as AV1 is 1.1 MB and looks far sharper. Use GIFs only where video
can't play (READMEs, some email clients).

#### Sizes (demo, measured)

| Video | AV1 1080 / 720 | H.264 1080 / 720 | Posters | Encode |
|---|---|---|---|---|
| 3-card grid, 21.5s, 60fps | 1.79 / 1.14 MB | 2.23 / 1.54 MB | 30 / 20 KB | 1:02 after capture |
| hero, 10.9s, 60fps | 0.54 / 0.37 MB | 0.64 / 0.43 MB | 10 / 10 KB | 0:29 |
| hero, 10.9s, 30fps | 0.44 / 0.30 MB | 0.55 / 0.41 MB | 10 / 10 KB | |

How the defaults were picked: VMAF against the lossless capture is ~97 for every candidate (100 is
identical), so the deciding test was a 12× amplified difference image on the grid's dark panels.
AV1 CRF 34 left a visible flat block with a colour offset; CRF 31 and lower were clean, so 30 has a
margin. SVT-AV1 preset 10 matches preset 5 within 0.3 VMAF and 7% size; ffmpeg-static's SVT build
has no SIMD, so preset 5 took 6 minutes for an 11s video (preset 10: 15s). If a section has photos
or large gradients, check one frame at 1:1 and lower the CRFs in `WEB` if needed.

## Smooth gradients

8-bit video has 219 steps from black to white. A soft gradient spread over 1080 pixels gets only a few of them:
visible bands. So every final video is brought to its size in 16 bits, and then:

1. **Smoothed.** What differs by less than 1.5 of 255 levels from its surroundings is evened out (ffmpeg's
   `deband`, four widths from 64 to 8px). Text, lines and edges differ by more, so they are not touched.
2. **Dithered.** A fine noise, half a step at most to either side, decides how the last rounding to 8 bits goes. It's
   the same in every colour (no colour specks) and in every frame (nothing moves, and it compresses well).

The `web` preset's AV1 is 10-bit: it's smoothed, and needs no noise. Drafts, posters and the `--keep-master` file are
left as captured. The filters are in `smoothed()` in `render.mjs`.

A detail fainter than 1.5 levels (white at 0.5% opacity, say) can disappear. It's hardly visible on any screen.

**No vignette, no added grain.** The showcase adds no gradients of its own (no vignette, no fades to black). Film
grain on top would turn into blocky noise when a platform compresses the video again.

## Sizes and render times

Measured on the demo (a laptop, Apple silicon): files are small because CRF spends bits only where
things move. Busy sections with photos or video inside will be several times larger.

| Video | social (`.mp4` / `-master.mp4`) |
|---|---|
| 3-card grid, 21.6s | 13 MB / 13 MB |
| Trailer of the grid, 9.8s | 6 MB / 6 MB (10 MB for the 1440p master) |

Rendering takes about 0.15 to 0.3s per frame on a GPU (every frame is 4K, and captured at least twice):
3 to 4 minutes for a 20-second `social` video, about half that for `x` (half the frames), half a minute
for a 10-second draft. The render prints how long is left.
