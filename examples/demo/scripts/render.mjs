#!/usr/bin/env node
/**
 * Renders a stage (`<url>?stage=<id>`) to MP4, frame by frame, on a controlled clock.
 * Framework-agnostic: it only needs a page that exposes `window.__stage` (templates/stage/Stage.tsx).
 *
 *   node render.mjs --stage features                                 (dev server already running on :5173)
 *   node render.mjs --stage hero --preset x --url http://localhost:3000/
 *   node render.mjs --stage features --serve "npm run dev" --out recordings
 *
 * Options
 *   --stage <id>      stage id (required)
 *   --preset <name>   social | x                                    (default: social; `default` = social)
 *   --url <url>       page that hosts the stage                       (default: http://localhost:5173/)
 *   --out <dir>       output folder, relative to the current folder   (default: recordings)
 *   --serve "<cmd>"   start the dev server with this command first, stop it at the end
 *   --name <file>     output base name                                (default: the stage id)
 *   --timeout <s>     page load timeout per attempt, seconds          (default: 60)
 *
 * How it works
 * - Headless Chromium at 1920×1080 CSS px, deviceScaleFactor 2 (3840×2160 frames): text and hairlines
 *   stay sharp on the tilted plane. ffmpeg downscales with lanczos.
 * - Playwright's page.clock owns Date, performance.now, timers and requestAnimationFrame. Math.random
 *   is seeded. The document timeline (CSS animations / transitions, WAAPI) is frozen over CDP, and every
 *   running animation is stepped by hand from its own currentTime, in lockstep with the clock.
 * - Each frame steps 1/fps (cumulative whole-ms steps: no drift), is captured as a lossless PNG and
 *   piped into ffmpeg (no frames on disk).
 * - Presets (see references/encoding.md):
 *   social   60fps, CRF 14, one capture, two files (`default` is an alias):
 *            <name>.mp4         H.264 High 4.2, -maxrate 50M -bufsize 62.5M (social platforms)
 *            <name>-master.mp4  same, uncapped (archive / editing)
 *   x        30fps: <name>-x.mp4, H.264 High 4.1, CRF 16, -maxrate 25M -bufsize 25M, 1s keyframes
 *
 * Dependencies (playwright, ffmpeg-static) are loaded from the project in the current folder first,
 * then from next to this script.
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const WIDTH = 1920
const HEIGHT = 1080
const SCALE = 2
const ENCODE = [
  '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-aq-mode', '3',
  '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
]
const PRESETS = {
  social: {
    fps: 60,
    outputs: (name) => [
      { file: `${name}.mp4`, args: ['-crf', '14', '-level:v', '4.2', '-maxrate', '50M', '-bufsize', '62.5M'] },
      { file: `${name}-master.mp4`, args: ['-crf', '14'] },
    ],
  },
  x: {
    fps: 30,
    outputs: (name) => [
      { file: `${name}-x.mp4`, args: ['-crf', '16', '-level:v', '4.1', '-maxrate', '25M', '-bufsize', '25M', '-g', '30'] },
    ],
  },
}

// ---------------------------------------------------------------------------------------------- args
const args = parseArgs(process.argv.slice(2))
const stageId = args.stage
/** Old names that still work. */
const ALIASES = { default: 'social' }
const presetName = ALIASES[args.preset] ?? args.preset ?? 'social'
const preset = PRESETS[presetName]
if (!stageId || !preset || args.help) {
  console.error(
    'Usage: node render.mjs --stage <id> [--preset social|x] [--url http://localhost:5173/] [--out recordings] [--serve "npm run dev"]',
  )
  process.exit(stageId && !preset ? 1 : args.help ? 0 : 1)
}
const baseUrl = args.url ?? 'http://localhost:5173/'
const outDir = path.resolve(args.out ?? 'recordings')
const loadTimeout = Number(args.timeout ?? 60) * 1000
const FPS = preset.fps
const FRAME_MS = 1000 / FPS
const outputs = preset.outputs(args.name ?? stageId).map((o) => ({ ...o, path: path.join(outDir, o.file) }))
const shown = (p) => (path.relative(process.cwd(), p).startsWith('..') ? p : path.relative(process.cwd(), p))
const outNames = outputs.map((o) => shown(o.path)).join(', ')
mkdirSync(outDir, { recursive: true })

const playwright = await load('playwright')
const chromium = playwright.chromium ?? playwright.default.chromium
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
  process.exit(130)
})

const browser = await chromium.launch()
let ffmpeg
let ffmpegDone
try {
  await waitForServer(baseUrl, 120_000)
  const stageUrl = withStage(baseUrl, stageId)

  // Robust load: a cold dev server can take a long time on its first request (dependency
  // pre-bundling, first compile). Try twice with a fresh page before giving up.
  let page
  for (let attempt = 1; ; attempt++) {
    page = await openStage(stageUrl)
    try {
      await page.goto(stageUrl, { waitUntil: 'load', timeout: loadTimeout })
      await page.waitForFunction(() => window.__stage?.ready === true, null, { timeout: loadTimeout })
      break
    } catch (err) {
      await page.close()
      if (attempt >= 2) throw new Error(`The stage did not load at ${stageUrl}: ${err.message.split('\n')[0]}`)
      console.log(`Page load attempt ${attempt} failed (${err.message.split('\n')[0]}). Retrying once…`)
    }
  }

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })

  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 100)
  await page.evaluate(() => {
    window.__renderSync = { last: performance.now(), seen: new WeakSet() }
    window.__stage.start()
  })

  const planned = await page.evaluate(() => window.__stage.status().total)
  console.log(`Rendering ${stageId}: ~${(planned / 1000).toFixed(1)}s planned (grows while a part's story runs long) at ${FPS}fps (${presetName}) → ${outNames}`)

  ffmpeg = spawn(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'warning', '-y',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
      '-filter_complex', [
        `[0:v]scale=${WIDTH}:${HEIGHT}:flags=lanczos+accurate_rnd+full_chroma_int`,
        'format=yuv420p',
        `split=${outputs.length}${outputs.map((_, i) => `[out${i}]`).join('')}`,
      ].join(','),
      ...outputs.flatMap((o, i) => ['-map', `[out${i}]`, ...ENCODE, '-r', String(FPS), ...o.args, o.path]),
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('error', reject)
    ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))))
  })

  const started = Date.now()
  let total = Math.ceil(planned / FRAME_MS)
  let frames = 0
  for (let i = 0; ; i++) {
    // runFor rounds to whole ms (1000/60 would run as 17ms, 2% fast): step to the rounded cumulative
    // frame time instead, 16/17ms steps, never more than 0.5ms off true time.
    if (i > 0) await page.clock.runFor(Math.round((i * 1000) / FPS) - Math.round(((i - 1) * 1000) / FPS))
    const status = await page.evaluate(syncFrame)
    if (status.t >= status.total) break
    total = Math.max(i + 1, Math.ceil(status.total / FRAME_MS))
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
    const png = Buffer.from(data, 'base64')
    if (!ffmpeg.stdin.write(png)) await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve))
    frames = i + 1
    const elapsed = (Date.now() - started) / 1000
    const eta = (elapsed / frames) * (total - frames)
    const line = `frame ${frames} of ${total}  ${((frames / total) * 100).toFixed(1)}%  eta ${clock(eta)}`
    if (process.stdout.isTTY) process.stdout.write(`\r${line}   `)
    else if (frames % Math.max(1, Math.round(total / 10)) === 0) console.log(line)
  }
  const timeline = await page.evaluate(() => window.__stage.timeline())
  ffmpeg.stdin.end()
  await ffmpegDone
  if (process.stdout.isTTY) process.stdout.write('\n')
  console.log(`${(frames / FPS).toFixed(2)}s, ${frames} frames. Done in ${clock((Date.now() - started) / 1000)}: ${outNames}`)
  const sec = (ms) => `${(ms / 1000).toFixed(2)}s`
  for (const shot of timeline) {
    const signal = shot.signalAt === undefined ? '' : `, signal at ${sec(shot.signalAt - shot.start)} into the shot`
    console.log(`  ${sec(shot.start).padStart(7)}  ${shot.name} (${sec(shot.duration)}${signal})`)
  }
} catch (err) {
  ffmpegDone?.catch(() => {})
  ffmpeg?.stdin.destroy()
  ffmpeg?.kill('SIGKILL')
  console.error('\n', err.message ?? err)
  process.exitCode = 1
} finally {
  await browser.close()
  stopServer()
}

// ---------------------------------------------------------------------------------------------- helpers

/** A fresh page with the fake clock and seeded Math.random installed before any page script runs. */
async function openStage() {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE })
  const page = await context.newPage()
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

function withStage(url, id) {
  const u = new URL(url)
  u.searchParams.set('stage', id)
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
  console.error(`Missing dependency "${name}". In your project run: npm install -D playwright ffmpeg-static && npx playwright install chromium`)
  process.exit(1)
}

function parseArgs(list) {
  const out = {}
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    if (!a.startsWith('--')) {
      // Positional form: <stage> [preset]
      if (!out.stage) out.stage = a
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
 * Returns the stage's status.
 */
async function syncFrame() {
  // React schedules work on MessageChannel (real time, not the fake clock): drain a few rounds.
  const tick = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel()
      channel.port1.onmessage = () => resolve()
      channel.port2.postMessage(0)
    })
  for (let i = 0; i < 3; i++) await tick()
  window.__stage.frame()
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
  return window.__stage.status()
}
