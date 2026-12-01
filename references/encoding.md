# Encoding

`render.mjs` captures at 3840×2160 (deviceScaleFactor 2), downscales once to 1920×1080 with lanczos,
and encodes H.264 with libx264 `-preset slow -tune film -aq-mode 3`, `yuv420p`, `+faststart`
(plays before it has fully downloaded). Encoding uses `ffmpeg-static`, so nothing else to install.

## Presets

### `social` (60fps): LinkedIn, Instagram, YouTube, Slack, decks

(`default` still works as an old name for `social`.)

One capture, two files:

| File | Settings | For |
|---|---|---|
| `<id>.mp4` | CRF 14, High profile level 4.2, `-maxrate 50M -bufsize 62.5M` | uploading: fully within level 4.2, so platforms accept it as is |
| `<id>-master.mp4` | CRF 14, uncapped | archive, editing in a video editor, re-encoding later |

### `x` (30fps): X (Twitter)

`<id>-x.mp4`: CRF 16, High profile level 4.1, `-maxrate 25M -bufsize 25M`, a keyframe every second
(`-g 30`), no audio. X re-encodes every upload and handles 30fps at 1080p best; sending it what it
wants avoids a second, blurrier encode.

## No grain, no vignette

8-bit video has 256 steps per channel. A smooth dark gradient spread over 1080 pixels gets a few
steps: visible bands. Grain on top hides them only until the platform re-encodes, then it turns into
blocky noise and costs bitrate. So:

- The stage adds no gradients (no vignette, no fades to black).
- If the design itself has a large dark gradient that bands, **dither it at the source**: add ±1 code
  value of static noise inside the gradient (a tiny tiled noise image or an SVG `feTurbulence` at low
  opacity, blended over the gradient only). Static, so it compresses well.

## Sizes and render times

Measured on the demo (a laptop, Apple silicon): files are small because CRF spends bits only where
things move. Busy sections with photos or video inside will be several times larger.

| Video | social (`.mp4` / `-master.mp4`) | x | Render time social / x |
|---|---|---|---|
| 3-card grid, 21.6s | 9 MB / 9 MB | 6 MB | 55s / 28s |
| 3-card grid, 11.1s | 5 MB / 5 MB | 3 MB | 32s / 16s |
| hero with layer blur, 11.1s | 3 MB / 3 MB | 3 MB | 98s / 49s |

Roughly 0.04s per frame at 4K capture, up to 0.15s with the `layer` depth of field (a full-frame
backdrop blur). The `x` preset renders about twice as fast (half the frames).
