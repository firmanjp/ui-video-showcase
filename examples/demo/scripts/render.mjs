#!/usr/bin/env node
/**
 * ui-video-showcase: renders a showcase (`<url>?showcase=<id>`) to MP4, frame by frame, on a controlled clock.
 * Framework-agnostic: it only needs a page that exposes `window.__showcase` (templates/showcase/Showcase.tsx).
 *
 *   node render.mjs --showcase features                              (dev server already running on :5173)
 *   node render.mjs --showcase hero --preset x --url http://localhost:3000/
 *   node render.mjs --showcase features --serve "npm run dev"
 *
 * Settings shared with the kit come from showcase.config.json in the current folder (the project root):
 * the URL parameter (`param`), the window handle (`handle`) and the output folder (`out`).
 *
 * Options
 *   --showcase <id>   showcase id (required; `--stage` still works)
 *   --preset <name>   social | x | web                              (default: social; `default` = social)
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
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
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
const preset = PRESETS[presetName]
if (!showcaseId || !preset || args.help) {
  console.error(
    'Usage: node render.mjs --showcase <id> [--preset social|x|web] [--fps 60|30] [--no-loop] [--url http://localhost:5173/] [--param showcase] [--out recordings/showcase] [--overwrite] [--serve "npm run dev"]',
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
const FRAME_MS = 1000 / FPS
const baseName = args.name ?? showcaseId
const outputs = preset.outputs(baseName).map((o) => ({ ...o, path: path.join(outDir, o.file) }))
const shown = (p) => (path.relative(process.cwd(), p).startsWith('..') ? p : path.relative(process.cwd(), p))
const webDir = path.join(outDir, `${baseName}-web`)
const outNames = isWeb ? `${shown(webDir)}/` : outputs.map((o) => shown(o.path)).join(', ')
await confirmOverwrite(isWeb ? [webDir] : outputs.map((o) => o.path))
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
  process.exit(130)
})

const browser = await chromium.launch()
let ffmpeg
let ffmpegDone
try {
  await waitForServer(baseUrl, 120_000)
  const showcaseUrl = withShowcase(baseUrl, showcaseId, loopParam)

  // Robust load: a cold dev server can take a long time on its first request (dependency
  // pre-bundling, first compile). Try twice with a fresh page before giving up.
  let page
  for (let attempt = 1; ; attempt++) {
    page = await openShowcase(showcaseUrl)
    try {
      await page.goto(showcaseUrl, { waitUntil: 'load', timeout: loadTimeout })
      await page.waitForFunction((h) => window[h]?.ready === true, handle, { timeout: loadTimeout })
      break
    } catch (err) {
      await page.close()
      if (attempt >= 2) throw new Error(`The showcase did not load at ${showcaseUrl}: ${err.message.split('\n')[0]}`)
      console.log(`Page load attempt ${attempt} failed (${err.message.split('\n')[0]}). Retrying once…`)
    }
  }

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })

  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 100)
  await page.evaluate((h) => {
    window.__renderSync = { last: performance.now(), seen: new WeakSet() }
    window[h].start()
  }, handle)

  const planned = await page.evaluate((h) => window[h].status().total, handle)
  console.log(`Rendering ${showcaseId}: ~${(planned / 1000).toFixed(1)}s planned (grows while a part's story runs long) at ${FPS}fps (${presetName}) → ${outNames}`)

  const capture = isWeb
    ? [
        // Lossless RGB master at 1080p: the web encodes need the total length (loop crossfade).
        '-vf', `scale=${WIDTH}:${HEIGHT}:flags=lanczos+accurate_rnd+full_chroma_int`,
        '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', '-pix_fmt', 'bgr24', outputs[0].path,
      ]
    : null
  ffmpeg = spawn(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'warning', '-y',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
      ...(capture ?? ['-filter_complex', [
        `[0:v]scale=${WIDTH}:${HEIGHT}:flags=lanczos+accurate_rnd+full_chroma_int`,
        'format=yuv420p',
        `split=${outputs.length}${outputs.map((_, i) => `[out${i}]`).join('')}`,
      ].join(','),
      ...outputs.flatMap((o, i) => ['-map', `[out${i}]`, ...ENCODE, '-r', String(FPS), ...o.args, o.path])]),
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
    const status = await page.evaluate(syncFrame, handle)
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
  const timeline = await page.evaluate((h) => window[h].timeline(), handle)
  const loop = await page.evaluate((h) => window[h].loop === true, handle)
  ffmpeg.stdin.end()
  await ffmpegDone
  if (process.stdout.isTTY) process.stdout.write('\n')
  if (isWeb) {
    console.log(`Captured ${(frames / FPS).toFixed(2)}s, ${frames} frames in ${clock((Date.now() - started) / 1000)}. Encoding for the web…`)
    await encodeWeb({ master: outputs[0].path, frames, loop })
  }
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
async function openShowcase() {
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
async function encodeWeb({ master, frames, loop }) {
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
  const scaled = (label, w, h) => `scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int`
  const graph = [
    base,
    `[base]split=2[big][small]`,
    `[big]split=2[v1080a][v1080h]`,
    `[small]${scaled('720', 1280, 720)},split=2[v720a][v720h]`,
  ].join(';')
  const file = (suffix) => path.join(webDir, `${name}${suffix}`)
  const encodes = WEB.sizes.flatMap(({ label }) => [
    '-map', `[v${label}a]`, '-an',
    '-c:v', 'libsvtav1', '-preset', String(WEB.av1.preset), '-crf', String(WEB.av1.crf[label]), '-g', gop,
    '-pix_fmt', 'yuv420p10le', '-svtav1-params', 'tune=0', '-r', String(FPS), '-f', 'webm', file(`-${label}.webm`),
    '-map', `[v${label}h]`, '-an',
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', String(WEB.h264.crf[label]),
    '-profile:v', 'high', '-level:v', label === '1080' ? (FPS > 30 ? '4.2' : '4.0') : (FPS > 30 ? '3.2' : '3.1'),
    '-maxrate', WEB.h264.maxrate[label], '-bufsize', `${parseInt(WEB.h264.maxrate[label]) * 2}M`,
    '-g', gop, '-keyint_min', gop, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(FPS), file(`-${label}.mp4`),
  ])
  const t0 = Date.now()
  await ffmpegRun(['-i', master, '-filter_complex', graph, ...encodes])
  // Posters: the video's first frame (with a loop, the frame the crossfade hands over to).
  const first = crossfade ? fade : 0
  for (const { label, width, height } of WEB.sizes) {
    await ffmpegRun([
      '-i', master, '-vf', `select=eq(n\\,${first}),${scaled(label, width, height)}`, '-frames:v', '1',
      '-c:v', 'libwebp', '-quality', String(WEB.posterQuality), file(`-poster-${label}.webp`),
    ])
  }
  const component = `${pascal(name)}Video`
  writeFileSync(path.join(webDir, 'embed.html'), embedHtml(name))
  writeFileSync(path.join(webDir, `${component}.tsx`), reactComponent(name, component))
  if (!args['keep-master']) rmSync(master)

  const rows = ['-1080.webm', '-1080.mp4', '-720.webm', '-720.mp4', '-poster-1080.webp', '-poster-720.webp']
  console.log(`Encoded in ${clock((Date.now() - t0) / 1000)}${crossfade ? `, loop crossfade ${WEB.loopFade}ms` : loop ? '' : ', no loop'}:`)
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
