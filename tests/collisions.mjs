#!/usr/bin/env node
/**
 * Collision test (real project test #1, bento-animation): installs the kit into a copy of
 * tests/collision-fixture/project, which already has
 *   - its own src/stage/ and a `?stage=` route (App.tsx),
 *   - a global `Window.__stage` type (src/stage/Stage.tsx),
 *   - an unrelated src/showcase/ folder,
 *   - its own `render:video` npm script and renderer,
 *   - existing videos in recordings/ and recordings/showcase/,
 *   - pinned playwright and ffmpeg-static versions,
 * and a hero whose timeline starts at once and pauses when its node row is off screen.
 * Then it applies what Claude would write (tests/collision-fixture/after), typechecks, builds, and
 * films the hero.
 *
 *   node tests/collisions.mjs            (needs examples/demo/node_modules: cd examples/demo && npm install)
 *
 * Prints PASS / FAIL per check, and the folder it ran in (frames for a look are saved there).
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FIXTURE = path.join(SKILL, 'tests', 'collision-fixture')
const MODULES = path.join(SKILL, 'examples', 'demo', 'node_modules')
const PORT = Number(process.env.PORT ?? 5311)
if (!existsSync(MODULES)) throw new Error('Run npm install in examples/demo first (the fixture borrows its node_modules).')

const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'showcase-collisions-'))
cpSync(path.join(FIXTURE, 'project'), dir, { recursive: true })
// Stored as _gitignore so the skill repo's git doesn't apply it to the fixture itself.
renameSync(path.join(dir, '_gitignore'), path.join(dir, '.gitignore'))
symlinkSync(MODULES, path.join(dir, 'node_modules'))
const p = (...parts) => path.join(dir, ...parts)
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`)
}
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', ...opts })

// ---------------------------------------------------------------------------------------------- before
const before = snapshot()

const dry = run('node', [path.join(SKILL, 'scripts', 'install.mjs'), '--dry-run', '--json'])
check('dry run writes nothing', dry.status === 0 && same(before, snapshot()), dry.stderr.trim())

const install = run('node', [path.join(SKILL, 'scripts', 'install.mjs'), '--json'])
check('install runs', install.status === 0, install.stderr.trim())
const report = JSON.parse(install.stdout)
const config = JSON.parse(readFileSync(p('showcase.config.json'), 'utf8'))
check('kit folder: src/showcase taken → src/ui-showcase', config.folder === 'src/ui-showcase', config.folder)
check('URL parameter: showcase (free; ?stage= stays the project\'s)', config.param === 'showcase', config.param)
check('npm script: render:video taken → render:showcase', config.script === 'render:showcase', config.script)
check('choices reported to the user', report.choices.length === 2, report.choices.join(' | '))
check('pinned packages reused, nothing to install', report.installCommand === null, JSON.stringify(report.packages))

const after = snapshot()
const changed = Object.keys(before).filter((f) => after[f] !== before[f])
check('no existing file replaced (package.json only gains a script)', changed.length === 1 && changed[0] === 'package.json', changed.join(', '))
const pkg = JSON.parse(readFileSync(p('package.json'), 'utf8'))
check('existing scripts and pinned versions kept', pkg.scripts['render:video'] === 'node scripts/render-social.mjs' && pkg.devDependencies.playwright === '1.65.1' && pkg.devDependencies['ffmpeg-static'] === '5.3.0')
check('example shot list not copied', !existsSync(p('src/ui-showcase/showcases/example.shots.ts')))

// ---------------------------------------------------------------------------------------------- what Claude writes
cpSync(path.join(FIXTURE, 'after', 'sections', 'Hero.tsx'), p('src/sections/Hero.tsx'))
cpSync(path.join(FIXTURE, 'after', 'showcases'), p('src/ui-showcase/showcases'), { recursive: true })
cpSync(path.join(FIXTURE, 'after', 'main.tsx'), p('src/main.tsx'))

const tsc = run(path.join(MODULES, '.bin', 'tsc'), ['--noEmit', '-p', '.'])
check('tsc passes (global Window.__stage and the kit side by side)', tsc.status === 0, (tsc.stdout + tsc.stderr).trim().split('\n').slice(0, 5).join(' / '))
const build = run(path.join(MODULES, '.bin', 'vite'), ['build', '--logLevel', 'error'])
check('vite build passes', build.status === 0, build.stderr.trim().split('\n')[0] ?? '')
const bundle = readdirSync(p('dist', 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(p('dist', 'assets', f), 'utf8')).join('\n')
check('production build has no showcase code (not even a lazy chunk)', !bundle.includes('camera arrives on the first tour step') && !readdirSync(p('dist', 'assets')).some((f) => f.startsWith('Showcase')))

// ---------------------------------------------------------------------------------------------- film it
const server = spawn(path.join(MODULES, '.bin', 'vite'), ['--port', String(PORT), '--strictPort'], { cwd: dir, stdio: 'ignore', detached: true })
try {
  const url = `http://localhost:${PORT}/`
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }

  // The project's own stage still answers on ?stage=.
  const { chromium } = createRequire(path.join(dir, 'package.json'))('playwright')
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`${url}?stage=demo`)
  const own = await page.locator('[data-project-stage]').textContent({ timeout: 15000 }).catch(() => null)
  check("project's ?stage= route untouched", own === 'Project stage: demo', String(own))
  await page.goto(`${url}?showcase=hero&debug=1`)
  await page.waitForFunction(() => window.__showcase?.ready === true, null, { timeout: 30000 }).catch(() => {})
  const boxes = await page.locator('[data-ui-showcase-world] span').allTextContents()
  check('debug view labels every target', ['section', 'nodes', 'badge'].every((id) => boxes.some((b) => b.startsWith(`${id} `))), boxes.join(' | '))
  await browser.close()

  const existing = readFileSync(p('recordings/showcase/hero.mp4'), 'utf8')
  const refused = run('node', ['scripts/render.mjs', '--showcase', 'hero', '--url', url], { stdio: ['ignore', 'pipe', 'pipe'] })
  check('render refuses to replace recordings/showcase/hero.mp4', refused.status === 1 && /already exist/.test(refused.stderr) && readFileSync(p('recordings/showcase/hero.mp4'), 'utf8') === existing, refused.stderr.trim().split('\n')[0])

  const render = run('node', ['scripts/render.mjs', '--showcase', 'hero', '--name', 'hero-take2', '--url', url], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 })
  const log = render.stdout
  check('render runs', render.status === 0, render.stderr.trim().split('\n').slice(-2).join(' / '))
  console.log(log.split('\n').filter((l) => !l.startsWith('frame')).join('\n'))
  const shot = (name) => {
    const m = log.match(new RegExp(`\\s([\\d.]+)s\\s+${name} \\(([\\d.]+)s(?:, signal at ([\\d.]+)s into the shot)?\\)`))
    return m ? { start: +m[1], length: +m[2], signal: m[3] === undefined ? null : +m[3] } : null
  }
  const nodes = shot('nodes')
  const badge = shot('badge')
  // Arrival on the node row = opening 2.0s + glide 1.3s. The visuals start then; the last node settles
  // 2.7s later (4 × 600 + 300), so its signal comes ~1.3 + 2.7 = 4.0s into the shot.
  check('node row lights after the camera lands (delay: arrival)', nodes?.signal !== null && nodes.signal > 1.3 + 2.5 && nodes.signal < 1.3 + 3.0, JSON.stringify(nodes))
  // The badge comes 3s after the last node (clock 5.4s): the clock only gets there if it keeps running
  // while the camera has zoomed the node row out of the window. Expected ~2.3s into the shot, on camera.
  check('badge appears with the row off screen, on camera (observeInView)', badge?.signal !== null && badge.signal > 1.3 && badge.length < 10, JSON.stringify(badge))

  // Frames for a look: just before the camera lands, and at each signal.
  const ffmpeg = createRequire(path.join(dir, 'package.json'))('ffmpeg-static')
  const video = p('recordings/showcase/hero-take2.mp4')
  const at = { 'arrival-0.2': 3.1, 'nodes-lit': nodes.start + nodes.signal, 'badge-in': badge.start + badge.signal }
  for (const [name, t] of Object.entries(at)) execFileSync(ffmpeg, ['-loglevel', 'error', '-y', '-ss', String(t), '-i', video, '-frames:v', '1', '-vf', 'scale=960:-1', p(`frame-${name}.png`)])
  const lit = (name) => {
    // Count lit nodes in a frame: the node blue (#1f50ea) as a share of the frame.
    const raw = execFileSync(ffmpeg, ['-loglevel', 'error', '-i', p(`frame-${name}.png`), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 64e6 })
    let blue = 0
    for (let i = 0; i < raw.length; i += 3) if (Math.abs(raw[i] - 0x1f) < 30 && Math.abs(raw[i + 1] - 0x50) < 30 && Math.abs(raw[i + 2] - 0xea) < 40) blue++
    return blue / (raw.length / 3)
  }
  const early = lit('arrival-0.2')
  const done = lit('nodes-lit')
  check('no node lit before the camera lands, all lit at the beat', early < 0.002 && done > 0.03, `blue share ${early.toFixed(4)} → ${done.toFixed(3)}`)
} finally {
  try {
    process.kill(-server.pid, 'SIGTERM')
  } catch {}
}

console.log(`\n${results.filter(Boolean).length}/${results.length} passed. Ran in ${dir}`)
process.exitCode = results.every(Boolean) ? 0 : 1

// ---------------------------------------------------------------------------------------------- helpers
function snapshot() {
  const out = {}
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      if (name === 'node_modules' || name === 'dist') continue
      const full = path.join(d, name)
      if (statSync(full).isDirectory()) walk(full)
      else out[path.relative(dir, full)] = createHash('sha1').update(readFileSync(full)).digest('hex')
    }
  }
  walk(dir)
  return out
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}
