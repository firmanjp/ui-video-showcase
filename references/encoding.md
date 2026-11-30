# Encoding

`render.mjs` captures at 3840×2160 (deviceScaleFactor 2), downscales once to 1920×1080 with lanczos,
and encodes H.264 with libx264 `-preset slow -tune film -aq-mode 3`, `yuv420p`, `+faststart`
(plays before it has fully downloaded). Encoding uses `ffmpeg-static`, so nothing else to install.

## Presets

### `default` (60fps): LinkedIn, Instagram, YouTube, websites, Slack, decks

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

## Sizes and lengths

A 30s video is roughly 60–150 MB for the master and 40–100 MB for the capped file, depending on how
much moves. Render time is about 0.3–1s per frame at 4K capture on a laptop (a 30s 60fps video:
~10–25 min). The `x` preset renders twice as fast (half the frames).
