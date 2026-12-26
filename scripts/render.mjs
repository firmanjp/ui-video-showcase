#!/usr/bin/env node
/**
 * ui-video-showcase: renders a showcase (`<url>?showcase=<id>`) to MP4, frame by frame, on a controlled clock.
 * Framework-agnostic: it only needs a page that exposes `window.__showcase` (templates/showcase/Showcase.tsx).
 *
 *   node render.mjs --showcase features                              (dev server already running on :5173)
 *   node render.mjs --showcase hero --preset x --url http://localhost:3000/
 *   node render.mjs --showcase features --serve "npm run dev"
 *   node render.mjs --showcase features --draft --shot 2             (a quick look at one shot)
 *
 * Settings shared with the kit come from showcase.config.json in the current folder (the project root):
 * the URL parameter (`param`), the window handle (`handle`) and the output folder (`out`).
 *
 * Options
 *   --showcase <id>   showcase id (required; `--stage` still works)
 *   --preset <name>   social | x | web                              (default: social; `default` = social)
 *   --draft           a quick look instead of a preset: 1280×720, 30fps, <name>-draft.mp4. The only
 *                     file that is replaced without asking
 *   --shot <n>        only this shot, from 1 (<name>-shot<n>.mp4). Not for web
 *   --1440p           social only: the master at 2560×1440, <name>-master-1440p.mp4, instead of 1080p
 *   --software        draw on the processor even when a GPU is available
 *   --fps <n>         web only: 60 or 30                              (default: 60)
 *   --no-loop         web only: no seamless loop                      (default: loop on for web)
 *   --keep-master     web only: keep the lossless 1080p master (<name>-master.mkv) in the folder
 *   --url <url>       page that hosts the showcase                    (default: http://localhost:5173/)
 *   --param <name>    URL parameter that opens a showcase             (default: config `param`, else showcase)
 *   --out <dir>       output folder, relative to the current folder   (default: config `out`, else recordings/showcase)
 *   --overwrite       replace existing output files (otherwise: asks in a terminal, stops elsewhere)
 *   --config <file>   settings file                                   (default: showcase.config.json)
 *   --serve "<cmd>"   start the dev server with this command first, stop it at the end
 *   --name <file>     output base name                                (default: the showcase id)
 *   --timeout <s>     page load timeout per attempt, seconds          (default: 60)
 *
 * How it works
 * - Headless Chromium at 1920×1080 CSS px, drawn at 2x (3840×2160 frames): text and hairlines stay sharp
 *   on the tilted plane. ffmpeg downscales with lanczos. The browser itself runs at 2x, in a window of
 *   that size (see fitWindow()). The first frame's size is checked.
 * - It draws on the GPU when a browser here can (see launch()), else on the processor: same picture,
 *   much slower with a lot of blur.
 * - A frame is only taken once two captures in a row are the same, so no part of it is missing.
 * - Very soft shadows, which Chrome cuts short in close-ups, are drawn another way: softShadows().
 * - Gradients are smoothed and dithered in 16 bits, so they have no bands: see smoothed(). Not in drafts.
 * - Playwright's page.clock owns Date, performance.now, timers and requestAnimationFrame. Math.random
 *   is seeded. The document timeline (CSS animations / transitions, WAAPI) is frozen over CDP, and every
 *   running animation is stepped by hand from its own currentTime, in lockstep with the clock.
 * - Each frame steps 1/fps (cumulative whole-ms steps: no drift), is captured as a lossless PNG and
 *   piped into ffmpeg (no frames on disk).
 * - Trailer style: every shot is filmed on a page of its own, one page at a time. Its close-ups take a lot
 *   of memory, and one shot alone (--shot) comes out the same as in the whole video.
 * - Presets (see references/encoding.md):
 *   social   60fps, CRF 14, one capture, two files (`default` is an alias):
 *            <name>.mp4         H.264 High 4.2, -maxrate 50M -bufsize 62.5M (social platforms)
 *            <name>-master.mp4  same, uncapped (archive / editing). 2560×1440 with --1440p
 *   x        30fps: <name>-x.mp4, H.264 High 4.1, CRF 16, -maxrate 25M -bufsize 25M, 1s keyframes
 *   web      for websites, a folder <out>/<name>-web/ (numbers in WEB below):
 *            <name>-1080.webm, <name>-720.webm   AV1 10-bit (SVT-AV1), first choice for browsers
 *            <name>-1080.mp4,  <name>-720.mp4    H.264 High 8-bit, fallback (Safari without AV1)
 *            <name>-poster-1080.webp, -720.webp  the first frame, shown before the video loads
 *            embed.html, <Name>Video.tsx         lazy-loading, reduced-motion-aware embed
 *            No audio track; 2s keyframes; seamless loop on by default (the showcase's Loop back shot,
 *            then the last 0.5s crossfades into the first, so the loop point is invisible).
 *
 * Dependencies (playwright 1.45 or later, ffmpeg-static) are loaded from the project in the current
 * folder first, then from next to this script.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const WIDTH = 1920
const HEIGHT = 1080
const FULL_HD = { width: WIDTH, height: HEIGHT }
const QHD = { width: 2560, height: 1440 }
const DRAFT = { fps: 30, width: 1280, height: 720 }
const ENCODE = [
  '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-aq-mode', '3',
  '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
]
/**
 * Web output: small files that loop. AV1 CRF is on SVT-AV1's 0-63 scale, H.264 on x264's 0-51.
 * Measured on the demo (references/encoding.md): these keep text and gradients clean.
 */
const WEB = {
  sizes: [
    { label: '1080', width: 1920, height: 1080 },
    { label: '720', width: 1280, height: 720 },
  ],
  /** SVT-AV1 preset 10: ffmpeg-static's SVT build has no SIMD, so slower presets take minutes for little gain. */
  av1: { preset: 10, crf: { 1080: 30, 720: 29 } },
  h264: { crf: { 1080: 22, 720: 21 }, maxrate: { 1080: '6M', 720: '4M' } },
  /** Keyframe every 2s: quick seeks and a clean restart at the loop point. */
  gopSeconds: 2,
  /** Crossfade of the loop point, ms (the showcase holds still at least this long, LOOP in camera.ts). */
  loopFade: 500,
  posterQuality: 90,
}

/**
 * Trailer: colours said explicitly, in the file and in the conversion (BT.709; ffmpeg would convert with
 * BT.601). The transfer is tagged as what it is, sRGB, so players show the browser's colours.
 */
const COLOUR = {
  scale: ':in_range=pc:out_range=tv:out_color_matrix=bt709',
  tag: 'setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=iec61966-2-1',
  args: ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1'],
}

const PRESETS = {
  social: {
    fps: 60,
    outputs: (name) => [
      { file: `${name}.mp4`, args: ['-crf', '14', '-level:v', '4.2', '-maxrate', '50M', '-bufsize', '62.5M'] },
      args['1440p']
        ? { file: `${name}-master-1440p.mp4`, args: ['-crf', '14'], size: QHD }
        : { file: `${name}-master.mp4`, args: ['-crf', '14'] },
    ],
  },
  x: {
    fps: 30,
    outputs: (name) => [
      { file: `${name}-x.mp4`, args: ['-crf', '16', '-level:v', '4.1', '-maxrate', '25M', '-bufsize', '25M', '-g', '30'] },
    ],
  },
  web: {
    fps: 60,
    web: true,
    // Captured once as a lossless master, then encoded by encodeWeb().
    outputs: (name) => [{ file: `${name}-web/${name}-master.mkv`, args: [] }],
  },
}

// ---------------------------------------------------------------------------------------------- args
const args = parseArgs(process.argv.slice(2))
const project = readConfig(args.config)
const showcaseId = args.showcase ?? args.stage
const param = args.param ?? project.param ?? 'showcase'
const handle = project.handle ?? '__showcase'
/** Old names that still work. */
const ALIASES = { default: 'social' }
const presetName = ALIASES[args.preset] ?? args.preset ?? 'social'
const draft = Boolean(args.draft)
const SCALE = draft ? 1 : 2
const only = args.shot === undefined ? null : Number(args.shot)
const preset = draft
  ? { fps: DRAFT.fps, outputs: (name) => [{ file: `${name}.mp4`, args: ['-crf', '16'] }] }
  : PRESETS[presetName]
if (!showcaseId || !preset || args.help) {
  console.error(
    'Usage: node render.mjs --showcase <id> [--preset social|x|web] [--draft] [--shot <n>] [--1440p] [--fps 60|30] [--no-loop] [--url http://localhost:5173/] [--param showcase] [--out recordings/showcase] [--overwrite] [--serve "npm run dev"]',
  )
  process.exit(showcaseId && !preset ? 1 : args.help ? 0 : 1)
}
const baseUrl = args.url ?? 'http://localhost:5173/'
const outDir = path.resolve(args.out ?? project.out ?? 'recordings/showcase')
const loadTimeout = Number(args.timeout ?? 60) * 1000
const isWeb = Boolean(preset.web)
const FPS = isWeb ? Number(args.fps ?? 60) : preset.fps
if (isWeb && FPS !== 60 && FPS !== 30) {
  console.error('--fps must be 60 or 30')
  process.exit(1)
}
if (only !== null && (!Number.isInteger(only) || only < 1 || isWeb)) {
  console.error(isWeb ? '--shot does not work with the web preset. Use --draft --shot <n>.' : '--shot must be 1 or more')
  process.exit(1)
}
if (args['1440p'] && (draft || presetName !== 'social')) {
  console.error('--1440p makes the master of the social preset larger. It does not work with --draft or another preset.')
  process.exit(1)
}
const FRAME_MS = 1000 / FPS
/** Frame i's time, whole ms (the clock steps in whole ms). */
const frameTime = (i) => Math.round((i * 1000) / FPS)
const baseName = `${args.name ?? showcaseId}${only === null ? '' : `-shot${only}`}${draft ? '-draft' : ''}`
const outputs = preset.outputs(baseName).map((o) => ({ ...o, path: path.join(outDir, o.file) }))
const shown = (p) => (path.relative(process.cwd(), p).startsWith('..') ? p : path.relative(process.cwd(), p))
const webDir = path.join(outDir, `${baseName}-web`)
const outNames = isWeb ? `${shown(webDir)}/` : outputs.map((o) => shown(o.path)).join(', ')
if (!draft) await confirmOverwrite(isWeb ? [webDir] : outputs.map((o) => o.path))
mkdirSync(isWeb ? webDir : outDir, { recursive: true })
/** web: seamless loop unless --no-loop. Other presets: the shot list decides (no URL override). */
const loopParam = isWeb ? (args['no-loop'] ? '0' : '1') : null

const playwright = await load('playwright')
const chromium = playwright.chromium ?? playwright.default.chromium
checkPlaywright()
const ffmpegStatic = await load('ffmpeg-static')
const ffmpegPath = ffmpegStatic.default ?? ffmpegStatic

// ---------------------------------------------------------------------------------------------- run
let server
if (args.serve) {
  console.log(`Starting the dev server: ${args.serve}`)
  server = spawn(args.serve, { shell: true, stdio: ['ignore', 'ignore', 'inherit'], detached: true })
}
const stopServer = () => {
  if (server && server.exitCode === null) {
    try {
      process.kill(-server.pid, 'SIGTERM')
    } catch {}
  }
}
process.on('SIGINT', () => {
  stopServer()
  rmSync(temporary, { recursive: true, force: true })
  process.exit(130)
})

const browser = await launch()
let fontsGivenUp = false
let ffmpeg
let ffmpegDone
/** For the pictures of noise, see writeNoise(). Removed at the end. */
const temporary = mkdtempSync(path.join(tmpdir(), 'showcase-'))
/** Shadows softShadows() could not handle, pictures that did not load. */
const toCheck = { shadows: new Set(), images: new Set() }
try {
  await waitForServer(baseUrl, 120_000)
  const showcaseUrl = withShowcase(baseUrl, showcaseId, loopParam)
  let film = await openFilm(showcaseUrl)
  const { shots, total: planned } = film
  const trailer = Boolean(shots)
  if (trailer && only !== null && only > shots.length) throw new Error(`There are ${shots.length} shots, so no shot ${only}.`)

  const length = trailer && only !== null ? shots[only - 1].duration : planned
  const what = only === null ? showcaseId : `${showcaseId}, shot ${only}`
  const about = trailer || only !== null ? '' : `~${(planned / 1000).toFixed(1)}s planned (grows while a part's story runs long) `
  console.log(`Rendering ${what}: ${about}at ${FPS}fps (${draft ? 'draft, 720p' : presetName}) → ${outNames}`)

  startEncoder(trailer)
  const started = Date.now()
  const progress = { frames: 0, total: Math.ceil(length / FRAME_MS), said: 0, retried: 0, unsettled: 0 }
  let timeline
  if (trailer) {
    await film.close()
    timeline = shots.map(({ name, start, duration }) => ({ name, start, duration }))
    for (let n = only ?? 1; n <= (only ?? shots.length); n++) {
      // One page at a time: a shot's page is closed before the next one opens.
      film = await openFilm(showcaseUrl, n)
      const { start, duration, lead } = shots[n - 1]
      const from = await film.start()
      if (Math.abs(from - (start - lead)) > 1) throw new Error(`Shot ${n} does not start where it should (${from} instead of ${start - lead}ms)`)
      await filmFrames(film, { at: from, from: start, to: () => start + duration, progress })
      timeline[n - 1] = (await film.timeline())[n - 1]
      await film.close()
    }
  } else {
    const from = await film.start()
    if (only === null) {
      await filmFrames(film, { at: from, from: 0, to: (status) => status.total, progress, grows: true })
    } else {
      // Earlier shots play first, not captured: when this one starts depends on when their signals come.
      const shot = async () => (await film.timeline())[only - 1]
      const first = await shot()
      if (!first) throw new Error(`There is no shot ${only}.`)
      await filmFrames(film, { at: from, shot, progress })
    }
    timeline = await film.timeline()
  }
  const { frames } = progress
  const loop = film.loop
  ffmpeg.stdin.end()
  await ffmpegDone
  if (process.stdout.isTTY) process.stdout.write('\n')
  if (isWeb) {
    console.log(`Captured ${(frames / FPS).toFixed(2)}s, ${frames} frames in ${clock((Date.now() - started) / 1000)}. Encoding for the web…`)
    await encodeWeb({ master: outputs[0].path, frames, loop, trailer })
  }
  console.log(`${(frames / FPS).toFixed(2)}s, ${frames} frames. Done in ${clock((Date.now() - started) / 1000)}: ${outNames}`)
  if (progress.retried) console.log(`${progress.retried} frames were captured again until complete.`)
  if (progress.unsettled) {
    console.warn(`${progress.unsettled} frames never came out the same twice, so something in the section moves on its own clock (a <video>, an animated image, a Web Worker). Check it in the video.`)
  }
  if (toCheck.shadows.size) {
    console.warn(`Chrome cuts these very soft shadows short in a close-up, so they look smaller than on the website (references/pitfalls.md): ${[...toCheck.shadows].join(', ')}`)
  }
  if (toCheck.images.size) console.warn(`These pictures did not load, so they are missing from the video: ${[...toCheck.images].join(', ')}`)
  const sec = (ms) => `${(ms / 1000).toFixed(2)}s`
  timeline.forEach((shot, i) => {
    if (only !== null && i !== only - 1) return
    const signal = shot.signalAt === undefined ? '' : `, signal at ${sec(shot.signalAt - shot.start)} into the shot`
    console.log(`  ${sec(shot.start).padStart(7)}  ${shot.name} (${sec(shot.duration)}${signal})`)
  })
} catch (err) {
  ffmpegDone?.catch(() => {})
  ffmpeg?.stdin.destroy()
  ffmpeg?.kill('SIGKILL')
  console.error('\n', err.message ?? err)
  process.exitCode = 1
} finally {
  await browser.close()
  stopServer()
  rmSync(temporary, { recursive: true, force: true })
}

// ---------------------------------------------------------------------------------------------- film

/**
 * A browser that draws on the GPU if there is one: Playwright's own full Chromium, else an installed
 * Chrome, else (or with --software) Playwright's small headless one, which always draws on the processor.
 */
async function launch() {
  const flags = [`--force-device-scale-factor=${SCALE}`, '--force-color-profile=srgb', `--window-size=${WIDTH},${HEIGHT}`]
  if (!args.software) {
    for (const channel of ['chromium', 'chrome']) {
      let candidate
      try {
        candidate = await chromium.launch({ channel, args: [...flags, '--force-gpu-mem-available-mb=4096'] })
        const session = await candidate.newBrowserCDPSession()
        const { gpu } = await session.send('SystemInfo.getInfo')
        const renderer = gpu.auxAttributes?.glRenderer ?? ''
        if (/^enabled/.test(gpu.featureStatus?.rasterization ?? '') && !/swiftshader|llvmpipe|software/i.test(renderer)) {
          console.log(`Drawing on the GPU (${channel === 'chrome' ? 'Chrome' : 'Chromium'} ${candidate.version()}).`)
          return candidate
        }
      } catch {}
      await candidate?.close().catch(() => {})
    }
  }
  console.log(`Drawing on the processor${args.software ? '' : ': no browser here can use a GPU, so lots of blur takes long'}.`)
  return chromium.launch({ args: flags })
}

/** Loads the showcase (or one shot of a trailer) on a new page, its clock stopped, ready to start. */
async function openFilm(url, shot) {
  if (shot !== undefined) {
    const u = new URL(url)
    u.searchParams.set('shot', shot)
    url = u.toString()
  }
  // Robust load: a cold dev server can take a long time on its first request (dependency
  // pre-bundling, first compile). Try twice with a fresh page before giving up.
  let page
  for (let attempt = 1; ; attempt++) {
    page = await openShowcase()
    try {
      await page.goto(url, { waitUntil: 'load', timeout: loadTimeout })
      await page.waitForFunction((h) => window[h]?.ready === true, handle, { timeout: loadTimeout })
      break
    } catch (err) {
      await page.close()
      if (attempt >= 2) throw new Error(`The showcase did not load at ${url}: ${err.message.split('\n')[0]}`)
      console.log(`Page load attempt ${attempt} failed (${err.message.split('\n')[0]}). Retrying once…`)
    }
  }

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
  // Until it's paused, the page's clock runs. On a busy computer the moment to pause at can already have
  // passed when the call arrives: try again, further ahead.
  for (let ahead = 100; ; ahead *= 5) {
    const now = await page.evaluate(() => Date.now())
    try {
      await page.clock.pauseAt(now + ahead)
      break
    } catch (err) {
      if (ahead > 5000) throw err
    }
  }
  const info = await page.evaluate((h) => ({ shots: window[h].shots, total: window[h].status().total, loop: window[h].loop === true }), handle)

  const shoot = async () => (await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data
  let checked = false
  /**
   * A font first used on this frame may still be loading, and stand-in letters would be captured. Real time,
   * at most 5s, like images. A font that never comes is waited for only once.
   */
  const fonts = async () => {
    if (fontsGivenUp) return
    const loading = page.evaluate(() => {
      void document.body.offsetWidth
      return document.fonts.status === 'loading' ? document.fonts.ready.then(() => true) : true
    })
    let timer
    const loaded = await Promise.race([loading, new Promise((resolve) => (timer = setTimeout(resolve, 5000, false)))])
    clearTimeout(timer)
    if (loaded) return
    loading.catch(() => {})
    fontsGivenUp = true
    console.warn('A font did not load within 5s: the video may show a stand-in font. Check it.')
  }
  return {
    ...info,
    /** Starts from the beginning. Returns the showcase's time then, ms. */
    start: () =>
      page.evaluate((h) => {
        window.__renderSync = { last: performance.now(), seen: new WeakSet() }
        window[h].start()
        return window[h].status().t
      }, handle),
    /** Moves the clock on and draws that moment. */
    step: async (ms) => {
      if (ms > 0) await page.clock.runFor(ms)
      return page.evaluate(syncFrame, handle)
    },
    timeline: () => page.evaluate((h) => window[h].timeline(), handle),
    /** A new copy's images may still be loading. Real time, at most 5s: the page's own clock stands still. */
    images: async () => {
      await Promise.race([
        page.evaluate(() => Promise.all([...document.images].filter((img) => img.loading !== 'lazy').map((img) => img.decode().catch(() => {}))).then(() => {})),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ])
      const missing = await page.evaluate(() => [...document.images].filter((img) => img.loading !== 'lazy' && img.currentSrc && !img.naturalWidth).map((img) => img.currentSrc.slice(0, 120)))
      for (const src of missing) toCheck.images.add(src)
    },
    /**
     * The picture, once two captures in a row are the same: a layer that has just appeared is sometimes
     * not drawn yet, and everything stands still meanwhile. Gives up after `tries` (a playing <video>).
     */
    capture: async (progress) => {
      await fonts()
      for (const name of await page.evaluate(softShadows)) toCheck.shadows.add(name)
      let picture = await shoot()
      if (!checked) {
        const size = [Buffer.from(picture, 'base64')].map((png) => `${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`)[0]
        const expected = `${WIDTH * SCALE}×${HEIGHT * SCALE}`
        if (size !== expected) throw new Error(`The browser captured ${size} instead of ${expected}.`)
        checked = true
      }
      const tries = progress.unsettled > 5 ? 1 : 10
      for (let i = 0; i < tries; i++) {
        const again = await shoot()
        if (again === picture) {
          if (i > 0) progress.retried++
          return Buffer.from(picture, 'base64')
        }
        picture = again
      }
      progress.unsettled++
      return Buffer.from(picture, 'base64')
    },
    close: () => page.close(),
  }
}

/**
 * Plays from `at` (the showcase's time now) in frame steps and captures the frames from `from` up to `to`,
 * or those of one `shot`. What comes before is played but not captured.
 */
async function filmFrames(film, { at, from = 0, to, shot, progress, grows = false }) {
  const started = Date.now()
  const before = progress.frames
  let time = at
  let first = true
  for (let i = Math.ceil((at * FPS) / 1000 - 1e-6); ; i++) {
    // runFor rounds to whole ms (1000/60 would run as 17ms, 2% fast): step to the rounded cumulative
    // frame time instead, 16/17ms steps, never more than 0.5ms off true time.
    const status = await film.step(frameTime(i) - time)
    time = frameTime(i)
    if (shot) {
      const { start, duration } = await shot()
      if (status.t < start) continue
      if (status.t >= start + duration || status.t >= status.total) break
      progress.total = Math.max(progress.frames + 1, Math.ceil(duration / FRAME_MS))
    } else {
      if (status.t >= to(status) || status.t >= status.total) break
      if (time < from) continue
      if (grows) progress.total = Math.max(i + 1, Math.ceil(status.total / FRAME_MS))
    }
    if (first) {
      await film.images()
      first = false
    }
    const png = await film.capture(progress)
    if (!ffmpeg.stdin.write(png)) await Promise.race([new Promise((resolve) => ffmpeg.stdin.once('drain', resolve)), ffmpegDone])
    progress.frames++
    const { frames, total } = progress
    const eta = ((Date.now() - started) / 1000 / (frames - before)) * (total - frames)
    const line = `frame ${frames} of ${total}  ${((frames / total) * 100).toFixed(1)}%  eta ${clock(eta)}`
    if (process.stdout.isTTY) process.stdout.write(`\r${line}   `)
    else if (Math.floor((frames / total) * 10) > progress.said) {
      progress.said = Math.floor((frames / total) * 10)
      console.log(line)
    }
  }
}

/**
 * Filters that bring a picture to `size` without bands. 8 bits make steps of soft gradients (a shadow, the fade
 * toward white), one value apart. In 16 bits, what differs by less than 1.5 values from its surroundings is
 * smoothed, the wide steps first; text and edges differ by more and stay as they are. Then `noise` (an input,
 * see writeNoise) decides how the last step to 8 bits rounds. 10-bit video needs no noise.
 */
function smoothed(input, { width, height }, noise, name) {
  const deband = [64, 32, 16, 8].map((range) => `deband=1thr=0.006:2thr=0.006:3thr=0.006:range=${range}:blur=0`).join(',')
  const picture = `[${input}]scale=${width}:${height}:flags=lanczos+accurate_rnd+full_chroma_int,format=gbrp16le,${deband}`
  return noise ? `${picture}[${name}16];[${name}16][${noise}]blend=all_mode=grainmerge:shortest=1` : picture
}

/**
 * One picture of noise, as ffmpeg input arguments: half a value of the video at most to either side. The same
 * in every channel (no colour specks) and in every frame (nothing moves, and it compresses well).
 */
function writeNoise({ width, height }) {
  const file = path.join(temporary, `noise-${height}.raw`)
  const plane = new Uint16Array(width * height)
  let seed = 7
  for (let i = 0; i < plane.length; i++) {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    // The video has 219 levels from black to white.
    plane[i] = Math.round(32768 + (((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5) * (65535 / 219))
  }
  const picture = Buffer.from(plane.buffer)
  writeFileSync(file, Buffer.concat([picture, picture, picture]))
  return ['-f', 'rawvideo', '-pix_fmt', 'gbrp16le', '-video_size', `${width}x${height}`, '-framerate', String(FPS), '-stream_loop', '-1', '-i', file]
}

/** ffmpeg, waiting for PNG frames. Trailers and nothing else get explicit colours: see COLOUR. */
function startEncoder(trailer) {
  const flags = 'flags=lanczos+accurate_rnd+full_chroma_int'
  const colour = trailer ? COLOUR.scale : ''
  const finish = ['format=yuv420p', ...(trailer ? [COLOUR.tag] : [])].join(',')
  const encode = [...(draft ? ENCODE.map((a) => (a === 'slow' ? 'fast' : a)) : ENCODE), ...(trailer ? COLOUR.args : [])]
  const encodes = outputs.map((o, i) => ['-map', `[out${i}]`, ...encode, '-r', String(FPS), ...o.args, o.path]).flat()
  let inputs = []
  let output
  if (isWeb) {
    // Lossless RGB master at 1080p: the web encodes need the total length (loop crossfade).
    output = ['-vf', `scale=${WIDTH}:${HEIGHT}:${flags}`, '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', '-pix_fmt', 'bgr24', outputs[0].path]
  } else if (draft) {
    output = ['-filter_complex', `[0:v]scale=${DRAFT.width}:${DRAFT.height}:${flags}${colour},${finish}[out0]`, ...encodes]
  } else {
    // Files of the same size share their picture. The noise replaces ffmpeg's own dithering (a visible pattern).
    const sizes = [...new Set(outputs.map((o) => o.size ?? FULL_HD))]
    inputs = sizes.flatMap(writeNoise)
    const graph = [
      `[0:v]split=${sizes.length}${sizes.map((_, n) => `[in${n}]`).join('')}`,
      ...sizes.map((size, n) => {
        const files = outputs.flatMap((o, i) => ((o.size ?? FULL_HD) === size ? [`[out${i}]`] : []))
        return `${smoothed(`in${n}`, size, `${n + 1}:v`, `s${n}`)},scale=${size.width}:${size.height}:${flags}:sws_dither=none${colour},${finish},split=${files.length}${files.join('')}`
      }),
    ]
    output = ['-filter_complex', graph.join(';'), ...encodes]
  }
  ffmpeg = spawn(
    ffmpegPath,
    ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', ...inputs, ...output],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  ffmpeg.stdin.on('error', () => {}) // ffmpeg quitting is reported by its exit code
  ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('error', reject)
    ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))))
  })
  ffmpegDone.catch(() => {})
}

// ---------------------------------------------------------------------------------------------- helpers

/** A fresh page with the fake clock and seeded Math.random installed before any page script runs. */
async function openShowcase() {
  let context = await browser.newContext({ viewport: null })
  let page = await context.newPage()
  if (!(await fitWindow(page))) {
    await context.close()
    context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE })
    page = await context.newPage()
  }
  page.on('pageerror', (err) => console.error('[page]', err.message))
  page.on('close', () => context.close().catch(() => {}))
  await page.addInitScript(() => {
    let seed = 0x5eed
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  return page
}

/**
 * Makes the browser's own window 1920×1080 inside, at 2x. With Playwright's viewport and deviceScaleFactor,
 * the page can be switched to 2x and back for every capture, drawn anew each time. False if it can't be done.
 */
async function fitWindow(page) {
  try {
    const cdp = await page.context().newCDPSession(page)
    const inside = () => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
    const fits = ([width, height, scale]) => width === WIDTH && height === HEIGHT && scale === SCALE
    let size = await inside()
    if (!fits(size)) {
      const { windowId, bounds } = await cdp.send('Browser.getWindowForTarget')
      await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: bounds.width + WIDTH - size[0], height: bounds.height + HEIGHT - size[1] } })
      for (let i = 0; i < 20 && !fits(size); i++) {
        await new Promise((resolve) => setTimeout(resolve, 50))
        size = await inside()
      }
    }
    await cdp.detach()
    return fits(size)
  } catch {
    return false
  }
}

/** Polls the URL until the server answers (any status below 500). */
async function waitForServer(url, timeout) {
  const deadline = Date.now() + timeout
  let said = false
  for (;;) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
      if (res.status < 500) return
    } catch {}
    if (Date.now() > deadline) throw new Error(`No server answered at ${url} within ${timeout / 1000}s. Start your dev server, or pass --serve "npm run dev".`)
    if (!said) {
      console.log(`Waiting for the dev server at ${url}…`)
      said = true
    }
    await new Promise((r) => setTimeout(r, 500))
  }
}

function withShowcase(url, id, loop) {
  const u = new URL(url)
  u.searchParams.set(param, id)
  if (loop !== null) u.searchParams.set('loop', loop)
  return u.toString()
}

/** Loads a package from the project in the current folder, else from next to this script. */
async function load(name) {
  const bases = [path.join(process.cwd(), 'package.json'), fileURLToPath(import.meta.url)]
  for (const base of bases) {
    try {
      const resolved = createRequire(base).resolve(name)
      return await import(pathToFileURL(resolved).href)
    } catch {}
  }
  console.error(
    `Missing dependency "${name}". Install only what is missing, at a version that fits the project (the skill's ` +
      `scripts/install.mjs prints the exact command), e.g. npm install -D ${name}` +
      (name === 'playwright' ? ' && npx playwright install chromium' : ''),
  )
  process.exit(1)
}

/** page.clock (the fake clock) came in Playwright 1.45. */
function checkPlaywright() {
  for (const base of [path.join(process.cwd(), 'package.json'), fileURLToPath(import.meta.url)]) {
    try {
      const pkg = createRequire(base)('playwright/package.json')
      const [major, minor] = pkg.version.split('.').map(Number)
      if (major === 1 && minor < 45) {
        console.error(`Playwright ${pkg.version} is too old: rendering needs 1.45 or later (page.clock). Upgrade it in the project, or ask before changing a pinned version.`)
        process.exit(1)
      }
      return
    } catch {}
  }
}

/** showcase.config.json (or --config): the settings the kit and this script share. */
function readConfig(file) {
  const target = path.resolve(file ?? 'showcase.config.json')
  if (!existsSync(target)) {
    if (file) {
      console.error(`No settings file at ${target}.`)
      process.exit(1)
    }
    return {}
  }
  try {
    return JSON.parse(readFileSync(target, 'utf8'))
  } catch (err) {
    console.error(`Could not read ${target}: ${err.message}`)
    process.exit(1)
  }
}

/** Never replace a video without a yes: --overwrite, or an answer in a terminal. */
async function confirmOverwrite(paths) {
  const existing = paths.filter((p) => existsSync(p))
  if (!existing.length || args.overwrite) return
  const list = existing.map((p) => `  ${shown(p)}`).join('\n')
  if (!process.stdin.isTTY) {
    console.error(`These files already exist:\n${list}\nNothing was rendered. Pass --overwrite to replace them, or --name <file> to write new ones.`)
    process.exit(1)
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question(`These files already exist:\n${list}\nReplace them? [y/N] `)
  rl.close()
  if (!/^y(es)?$/i.test(answer.trim())) {
    console.log('Nothing was rendered. Use --name <file> to write new files.')
    process.exit(0)
  }
}

function parseArgs(list) {
  const out = {}
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    if (!a.startsWith('--')) {
      // Positional form: <showcase> [preset]
      if (!out.showcase) out.showcase = a
      else if (!out.preset) out.preset = a
      continue
    }
    const key = a.slice(2)
    const next = list[i + 1]
    if (next === undefined || next.startsWith('--')) out[key] = true
    else {
      out[key] = next
      i++
    }
  }
  return out
}

function clock(seconds) {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Runs in the page after each clock step: let React settle, pose the camera, step every animation.
 * Returns the showcase's status.
 */
async function syncFrame(handle) {
  // React schedules work on MessageChannel (real time, not the fake clock): drain a few rounds.
  const tick = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel()
      channel.port1.onmessage = () => resolve()
      channel.port2.postMessage(0)
    })
  for (let i = 0; i < 3; i++) await tick()
  window[handle].frame()
  for (let i = 0; i < 3; i++) await tick()

  // Step every running animation by the clock's delta, from its own current time. Libraries that pin
  // WAAPI startTime to the (fake) performance.now would otherwise sit at a negative currentTime on the
  // frozen document timeline: negative counts as just started.
  const sync = window.__renderSync
  const now = performance.now()
  const delta = now - sync.last
  sync.last = now
  for (const animation of document.getAnimations()) {
    if (animation.playState !== 'running') continue
    const current = Math.max(0, Number(animation.currentTime ?? 0))
    if (!sync.seen.has(animation)) {
      sync.seen.add(animation)
      animation.currentTime = current
      continue
    }
    animation.currentTime = current + delta * animation.playbackRate
  }
  await tick()
  return window[handle].status()
}

/**
 * Runs in the page before each capture. Chrome stops growing a shadow at 128 captured px of deviation (half
 * the CSS blur, times the camera's zoom, times 2), so in a close-up a very soft shadow comes out too small.
 * Such a box-shadow is drawn as a calculated picture instead, in the element's border-image: the same place
 * in the drawing order, clipped by the same parents, no change to the layout or the DOM. It's set with a
 * paused animation, which starts no CSS transitions, and is read anew on every frame, so shadows that change
 * keep changing. Returns what can't be done this way, for a warning.
 */
async function softShadows() {
  const LIMIT = 128
  const memory = (window.__softShadows ??= { drawn: new Map(), pictures: new Map() })
  const problems = []
  const px = (text) => parseFloat(text) || 0
  /** Splits at the commas between shadows, not at those inside a colour. */
  const list = (value) => (value === 'none' ? [] : value.split(/,(?![^(]*\))/)).map((text) => {
    const color = text.match(/^\s*(#\w+|[\w-]+\([^)]*\)|[a-z]+)/)[1]
    const [x, y, blur, spread = 0] = [...text.replace(color, '').matchAll(/(-?[\d.]+(?:e-?\d+)?)px/g)].map((m) => Number(m[1]))
    return { text: text.trim(), color, x, y, blur, spread, inset: /\binset\b/.test(text) }
  })

  // Off first, all at once, to read the section's own styles.
  for (const [element, sides] of memory.drawn) {
    for (const animation of Object.values(sides)) animation.cancel()
    if (!element.isConnected) memory.drawn.delete(element)
  }
  const todo = []
  for (const element of document.body.querySelectorAll('*')) {
    if (!(element instanceof HTMLElement)) continue
    for (const side of ['', '::before', '::after']) {
      const css = getComputedStyle(element, side || null)
      if (side && (css.content === 'none' || css.content === 'normal')) continue
      if (css.visibility !== 'visible' || css.display === 'none') continue
      const hasText = !side && css.textShadow !== 'none' && [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim())
      if (css.boxShadow === 'none' && !hasText) continue

      // How large it's drawn: on the screen, or in its own layer if the kit lays it out larger.
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      const zoom = element.currentCSSZoom ?? 1
      const scale = devicePixelRatio * Math.max(zoom, rect.width / (element.offsetWidth || Infinity), rect.height / (element.offsetHeight || Infinity))
      // A little below the limit: how large a tilted layer is drawn is only known roughly.
      const soft = ({ blur }) => (blur / 2) * scale > LIMIT * 0.8
      const clipped = ({ blur }) => (blur / 2) * scale > LIMIT * 1.1
      const name = `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${[...element.classList].slice(0, 2).map((c) => `.${c}`).join('')}${side}`
      if (hasText && list(css.textShadow).some(clipped)) problems.push(`${name} (text-shadow)`)
      const shadows = list(css.boxShadow)
      const was = memory.drawn.get(element)?.[side]
      // Once drawn this way it stays so: no change in the middle of a shot.
      const outer = shadows.filter((shadow) => !shadow.inset && (soft(shadow) || (was && shadow.blur > 0)))
      if (shadows.some((shadow) => shadow.inset && clipped(shadow))) problems.push(`${name} (inset shadow)`)
      if (!outer.length || !(was || outer.some(soft))) continue

      const size = (axis, ends) => {
        const own = px(css[axis]) + (css.boxSizing === 'border-box' ? 0 : ends.reduce((sum, end) => sum + px(css[`padding${end}`]) + px(css[`border${end}Width`]), 0))
        const whole = side ? own : element[axis === 'width' ? 'offsetWidth' : 'offsetHeight']
        return Math.abs(own - whole) <= 1 ? own : whole
      }
      const [w, h] = [size('width', ['Left', 'Right']), size('height', ['Top', 'Bottom'])]
      const ends = ['Top', 'Right', 'Bottom', 'Left']
      const borders = ends.map((end) => `${css[`border${end}Width`]} ${css[`border${end}Style`]} ${css[`border${end}Color`]}`)
      const bordered = ends.some((end) => px(css[`border${end}Width`]) > 0)
      const plain = !bordered || (borders.every((border) => border === borders[0]) && css.borderTopStyle === 'solid' && css.outlineStyle === 'none')
      if (!plain || css.borderImageSource !== 'none' || css.display === 'inline' || css.borderCollapse === 'collapse' || !w || !h) {
        if (outer.some(clipped)) problems.push(name)
        continue
      }
      const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((corner) => {
        const [a, b = a] = css[`border${corner}Radius`].split(' ')
        return [a.endsWith('%') ? (px(a) / 100) * w : px(a), b.endsWith('%') ? (px(b) / 100) * h : px(b)]
      })
      const fit = Math.min(1, w / (corners[0][0] + corners[1][0] || 1), w / (corners[2][0] + corners[3][0] || 1), h / (corners[0][1] + corners[3][1] || 1), h / (corners[1][1] + corners[2][1] || 1))
      todo.push({
        element, side, w, h, outer,
        corners: corners.map(([a, b]) => [a * fit, b * fit]),
        rest: shadows.filter((shadow) => !outer.includes(shadow)).map(({ text }) => text).join(', ') || 'none',
        border: bordered ? { outlineStyle: 'solid', outlineWidth: css.borderTopWidth, outlineColor: css.borderTopColor, outlineOffset: `-${css.borderTopWidth}` } : {},
      })
    }
  }

  /** The shadow around the box, not under it, as an SVG. Each blur is drawn small and scaled up: it has no detail to lose. */
  const draw = ({ w, h, outer, corners }) => {
    const margin = Math.ceil(Math.max(...outer.map(({ x, y, blur, spread }) => Math.max(Math.abs(x), Math.abs(y)) + Math.max(0, spread) + blur * 1.6)))
    const [width, height] = [w + 2 * margin, h + 2 * margin]
    const images = outer.toReversed().map(({ color, x, y, blur, spread }) => {
      const small = 24 / (blur / 2)
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(width * small), height: Math.ceil(height * small) })
      const context = canvas.getContext('2d')
      const alpha = color.match(/^rgba\(.*,\s*([\d.]+)\)$/)?.[1] ?? color.match(/\/\s*([\d.]+)\)$/)?.[1] ?? 1
      context.scale(canvas.width / width, canvas.height / height)
      context.filter = 'blur(24px)'
      context.fillStyle = color.replace(/^rgba\((.*),[^,]*\)$/, 'rgb($1)').replace(/\s*\/[^/]*\)$/, ')')
      context.beginPath()
      const box = [Math.max(0, w + 2 * spread), Math.max(0, h + 2 * spread)]
      context.roundRect(margin + x - spread, margin + y - spread, ...box, corners.map(([a, b]) => ({ x: a && Math.max(0, a + spread), y: b && Math.max(0, b + spread) })))
      context.fill()
      return `<image href="${canvas.toDataURL()}" width="${width}" height="${height}" preserveAspectRatio="none" opacity="${alpha}"/>`
    })
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = corners
    const [l, t, r, b] = [margin, margin, margin + w, margin + h]
    const hole = `M${l + ax} ${t}H${r - bx}A${bx} ${by} 0 0 1 ${r} ${t + by}V${b - cy}A${cx} ${cy} 0 0 1 ${r - cx} ${b}H${l + dx}A${dx} ${dy} 0 0 1 ${l} ${b - dy}V${t + ay}A${ax} ${ay} 0 0 1 ${l + ax} ${t}Z`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><clipPath id="c"><path clip-rule="evenodd" d="M0 0H${width}V${height}H0Z${hole}"/></clipPath><g clip-path="url(#c)">${images.join('')}</g></svg>`
    return { margin, url: `data:image/svg+xml;base64,${btoa(svg)}` }
  }
  await Promise.all(todo.map(async (item) => {
    const key = JSON.stringify([item.w, item.h, item.corners, item.outer.map(({ text }) => text)])
    let picture = memory.pictures.get(key)
    if (!picture) {
      if (memory.pictures.size > 200) memory.pictures.clear()
      memory.pictures.set(key, (picture = draw(item)))
      picture.image = Object.assign(new Image(), { src: picture.url })
    }
    await picture.image.decode()
    item.picture = picture
  }))
  for (const { element, side, rest, border, picture } of todo) {
    const look = {
      boxShadow: rest, ...border, borderImageSource: `url("${picture.url}")`, borderImageSlice: '0 fill',
      borderImageWidth: '0', borderImageOutset: `${picture.margin}px`, borderImageRepeat: 'stretch',
    }
    const animation = element.animate([look, look], { duration: 1, fill: 'both', pseudoElement: side || undefined })
    animation.pause()
    memory.drawn.set(element, { ...memory.drawn.get(element), [side]: animation })
  }
  return problems
}

// ---------------------------------------------------------------------------------------------- web

/** Runs ffmpeg with `list` and resolves when it exits cleanly. */
function ffmpegRun(list) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...list], {
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, SVT_LOG: '1' }, // SVT-AV1: errors only
    })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))))
  })
}

/** AV1 and H.264 codec strings for the <source type>, by frame rate (levels for 1080p). */
function codecs(fps) {
  return {
    av1: fps > 30 ? 'av01.0.09M.10' : 'av01.0.08M.10',
    h264: fps > 30 ? 'avc1.64002A' : 'avc1.640028',
  }
}

/**
 * From the lossless master: AV1 WebM + H.264 MP4 at 1080p and 720p, two WebP posters, embed.html and a
 * React component. With a loop, the last `loopFade` ms crossfade into the first (the video starts
 * `loopFade` in, so its last frame flows into its first).
 */
async function encodeWeb({ master, frames, loop, trailer }) {
  const name = baseName
  const fade = Math.round((WEB.loopFade / 1000) * FPS)
  const crossfade = loop && frames > fade * 3
  const gop = String(WEB.gopSeconds * FPS)
  // Matroska keeps ms timestamps (16/17ms at 60fps): renumber frames so trims and the crossfade are exact.
  const input = `[0:v]settb=1/${FPS},setpts=N[src];`
  const base = input + (crossfade
    ? `[src]split[a][b];[a]trim=start_frame=${fade},setpts=PTS-STARTPTS[main];` +
      `[b]trim=end_frame=${fade},setpts=PTS-STARTPTS[head];` +
      // duration spans fade - 1 frames, so the last frame is 100% the head: no ghost of the ending at the seam.
      `[main][head]xfade=transition=fade:duration=${(fade - 1) / FPS}:offset=${(frames - 2 * fade) / FPS}[base]`
    : '[src]null[base]')
  const scaled = (w, h) => `scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int`
  const graph = [
    base,
    `[base]split=4${WEB.sizes.map(({ label }) => `[${label}a][${label}h]`).join('')}`,
    // Smooth gradients: enough for 10-bit AV1, with the noise for 8-bit H.264.
    ...WEB.sizes.flatMap((size, i) => {
      const { label, width, height } = size
      const last = `${scaled(width, height)}:sws_dither=none${trailer ? COLOUR.scale : ''}`
      const tag = trailer ? `,${COLOUR.tag}` : ''
      return [
        `${smoothed(`${label}a`, size)},${last},format=yuv420p10le${tag}[v${label}a]`,
        `${smoothed(`${label}h`, size, `${i + 1}:v`, `s${label}`)},${last},format=yuv420p${tag}[v${label}h]`,
      ]
    }),
  ].join(';')
  const file = (suffix) => path.join(webDir, `${name}${suffix}`)
  const encodes = WEB.sizes.flatMap(({ label }) => [
    '-map', `[v${label}a]`, '-an', ...(trailer ? COLOUR.args : []),
    '-c:v', 'libsvtav1', '-preset', String(WEB.av1.preset), '-crf', String(WEB.av1.crf[label]), '-g', gop,
    '-pix_fmt', 'yuv420p10le', '-svtav1-params', 'tune=0', '-r', String(FPS), '-f', 'webm', file(`-${label}.webm`),
    '-map', `[v${label}h]`, '-an', ...(trailer ? COLOUR.args : []),
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', String(WEB.h264.crf[label]),
    '-profile:v', 'high', '-level:v', label === '1080' ? (FPS > 30 ? '4.2' : '4.0') : (FPS > 30 ? '3.2' : '3.1'),
    '-maxrate', WEB.h264.maxrate[label], '-bufsize', `${parseInt(WEB.h264.maxrate[label]) * 2}M`,
    '-g', gop, '-keyint_min', gop, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(FPS), file(`-${label}.mp4`),
  ])
  const t0 = Date.now()
  await ffmpegRun(['-i', master, ...WEB.sizes.flatMap(writeNoise), '-filter_complex', graph, ...encodes])
  // Posters: the video's first frame (with a loop, the frame the crossfade hands over to).
  const first = crossfade ? fade : 0
  for (const { label, width, height } of WEB.sizes) {
    await ffmpegRun([
      '-i', master, '-vf', `select=eq(n\\,${first}),${scaled(width, height)}`, '-frames:v', '1',
      '-c:v', 'libwebp', '-quality', String(WEB.posterQuality), file(`-poster-${label}.webp`),
    ])
  }
  const component = `${pascal(name)}Video`
  writeFileSync(path.join(webDir, 'embed.html'), embedHtml(name))
  writeFileSync(path.join(webDir, `${component}.tsx`), reactComponent(name, component))
  if (!args['keep-master']) rmSync(master)

  const rows = ['-1080.webm', '-1080.mp4', '-720.webm', '-720.mp4', '-poster-1080.webp', '-poster-720.webp']
  console.log(`Encoded in ${clock((Date.now() - t0) / 1000)}${crossfade ? `, loop crossfade ${WEB.loopFade}ms` : trailer ? ', loops with a cut' : loop ? '' : ', no loop'}:`)
  for (const suffix of rows) {
    const bytes = statSync(file(suffix)).size
    console.log(`  ${`${name}${suffix}`.padEnd(name.length + 18)} ${(bytes / 1024 / 1024).toFixed(2).padStart(6)} MB`)
  }
  console.log(`  embed.html, ${component}.tsx`)
}

function pascal(text) {
  return text.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase())
}

/** The <video> markup and its script, shared by embed.html (and printed in the docs). */
function videoSnippet(name) {
  const c = codecs(FPS)
  return `<!-- ${name}: muted, looping, lazy-loaded showcase video. Keep these files next to each other. -->
<video class="showcase-video" muted autoplay loop playsinline preload="none"
  width="1920" height="1080" poster="${name}-poster-720.webp" data-poster-hd="${name}-poster-1080.webp"
  style="display:block;width:100%;height:auto;aspect-ratio:16/9">
  <source data-src="${name}-720.webm" data-src-hd="${name}-1080.webm" type='video/webm; codecs="${c.av1}"'>
  <source data-src="${name}-720.mp4" data-src-hd="${name}-1080.mp4" type='video/mp4; codecs="${c.h264}"'>
</video>
<script>
  // Loads each .showcase-video when it comes near the screen, plays it while visible, pauses it off
  // screen. Picks the 1080p files when the video is shown wider than 1280 device pixels. With
  // "reduce motion" on, only the poster shows.
  (() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const video of document.querySelectorAll('video.showcase-video')) {
      const big = video.clientWidth * devicePixelRatio > 1280
      if (big) video.poster = video.dataset.posterHd
      video.autoplay = false // this script decides when to play
      if (reduce) continue
      let loaded = false
      let visible = false
      const play = () => visible && loaded && video.play().catch(() => {})
      new IntersectionObserver(([entry], observer) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        for (const source of video.querySelectorAll('source')) source.src = big ? source.dataset.srcHd : source.dataset.src
        video.load()
        loaded = true
        play()
      }, { rootMargin: '400px 0px' }).observe(video)
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        if (visible) play()
        else video.pause()
      }).observe(video)
    }
  })()
</script>`
}

function embedHtml(name) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
<style>body { margin: 0; padding: 40px; background: #888; font: 14px/1.5 system-ui, sans-serif; } main { max-width: 1200px; margin: 0 auto; }</style>
</head>
<body>
<main>
${videoSnippet(name)}
</main>
</body>
</html>
`
}

function reactComponent(name, component) {
  const c = codecs(FPS)
  return `import { useEffect, useRef, type CSSProperties } from 'react'

/**
 * ${name}: muted, looping showcase video. Copy the ${name}-web folder into your public folder
 * (e.g. public/videos/${name}-web/) and set \`src\` to where it is served from.
 *
 * Loads when the video comes near the screen, plays while visible, pauses off screen, picks the
 * 1080p files on wide or high-density screens, and shows only the poster with "reduce motion" on.
 */
export default function ${component}({
  src = '/videos/${name}-web/',
  className,
  style,
}: {
  src?: string
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = true // React does not always set the muted attribute
    video.autoplay = false // this effect decides when to play
    const big = video.clientWidth * devicePixelRatio > 1280
    video.poster = src + (big ? '${name}-poster-1080.webp' : '${name}-poster-720.webp')
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let loaded = false
    let visible = false
    const play = () => visible && loaded && video.play().catch(() => {})
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        for (const source of video.querySelectorAll('source')) source.src = src + (big ? source.dataset.srcHd : source.dataset.src)
        video.load()
        loaded = true
        play()
      },
      { rootMargin: '400px 0px' },
    )
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) play()
      else video.pause()
    })
    near.observe(video)
    onScreen.observe(video)
    return () => {
      near.disconnect()
      onScreen.disconnect()
    }
  }, [src])

  return (
    <video
      ref={ref}
      className={className}
      style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '16 / 9', ...style }}
      width={1920}
      height={1080}
      muted
      autoPlay
      loop
      playsInline
      preload="none"
      poster={src + '${name}-poster-720.webp'}
    >
      <source data-src="${name}-720.webm" data-src-hd="${name}-1080.webm" type='video/webm; codecs="${c.av1}"' />
      <source data-src="${name}-720.mp4" data-src-hd="${name}-1080.mp4" type='video/mp4; codecs="${c.h264}"' />
    </video>
  )
}
`
}
