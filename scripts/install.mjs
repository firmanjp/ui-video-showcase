#!/usr/bin/env node
/**
 * ui-video-showcase: installs (or updates) the showcase kit in the project in the current folder.
 *
 *   node <skill>/scripts/install.mjs                 check, then install
 *   node <skill>/scripts/install.mjs --dry-run       only report what it would do
 *   node <skill>/scripts/install.mjs --folder src/video --param video
 *   node <skill>/scripts/install.mjs --json          the report as JSON only
 *
 * Before writing anything it checks what the project already uses, and picks free names:
 * - kit folder      src/showcase, else src/ui-showcase, src/video-showcase
 * - URL parameter   ?showcase=, else ?ui-showcase=, ?video-showcase=
 * - window handle   __showcase, else __uiShowcase
 * - render script   scripts/render.mjs, else scripts/render-showcase.mjs
 * - npm script      render:video, else render:showcase
 * Every choice goes in one file, showcase.config.json at the project root, read by the kit and by
 * render.mjs. Nothing that exists is replaced. With a showcase.config.json already there, it updates
 * that install: the kit's files are refreshed, its showcases/ folder (your shot lists) is kept.
 *
 * It does not install packages: it prints the command for the ones that are missing, at versions
 * that fit what the project already has.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const KIT = path.join(SKILL, 'templates', 'showcase')
const RENDER = path.join(SKILL, 'scripts', 'render.mjs')
const MARK = 'ui-video-showcase'
const ROOT = process.cwd()
const args = parseArgs(process.argv.slice(2))
const dry = Boolean(args['dry-run'])

const pkgPath = path.join(ROOT, 'package.json')
if (!existsSync(pkgPath)) fail('No package.json here. Run this from the project root.')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies }
if (!allDeps.react) fail('This project does not depend on react: the showcase kit films React sections only.')

const configPath = path.join(ROOT, 'showcase.config.json')
const existing = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : null
const notes = []

// ---------------------------------------------------------------------------------------------- names
const srcDir = ['src', 'app'].find((d) => isDir(path.join(ROOT, d))) ?? 'src'
const sources = listSources(ROOT, existing?.folder)

const folder =
  args.folder ??
  existing?.folder ??
  pick([`${srcDir}/showcase`, `${srcDir}/ui-showcase`, `${srcDir}/video-showcase`], (f) => !existsSync(path.join(ROOT, f)), 'kit folder')
if (!existing && existsSync(path.join(ROOT, folder))) fail(`${folder} already exists. Pass --folder with a free folder.`)

const paramTaken = (p) => {
  const re = new RegExp(`\\.(get|has|getAll)\\(\\s*['"\`]${escape(p)}['"\`]|[?&]${escape(p)}=`)
  return sources.find((file) => re.test(readFileSync(file, 'utf8')))
}
const param = args.param ?? existing?.param ?? pick(['showcase', 'ui-showcase', 'video-showcase'], (p) => !paramTaken(p), 'URL parameter', paramTaken)
const handleTaken = (h) => sources.find((file) => readFileSync(file, 'utf8').includes(h))
const handle = existing?.handle ?? pick(['__showcase', '__uiShowcase'], (h) => !handleTaken(h), 'window handle', handleTaken)
const out = existing?.out ?? 'recordings/showcase'

const renderRel =
  existing?.render ??
  pick(['scripts/render.mjs', 'scripts/render-showcase.mjs'], (f) => !existsSync(path.join(ROOT, f)) || ours(path.join(ROOT, f)), 'render script')
const scriptName =
  existing?.script ??
  pick(['render:video', 'render:showcase'], (n) => !pkg.scripts?.[n] || pkg.scripts[n].includes(renderRel), 'npm script')

// An update replaces the kit's files and the render script: name the ones that change.
if (existing) {
  const differs = (from, to) => existsSync(to) && readFileSync(from, 'utf8') !== readFileSync(to, 'utf8')
  const replaced = listFiles(KIT)
    // config.ts holds a path written at install.
    .filter((f) => !f.startsWith('showcases/') && f !== 'config.ts' && differs(path.join(KIT, f), path.join(ROOT, folder, f)))
    .map((f) => `${folder}/${f}`)
  if (differs(RENDER, path.join(ROOT, renderRel))) replaced.push(renderRel)
  if (replaced.length) notes.push(`${dry ? 'Would replace' : 'Replaced'} ${replaced.join(', ')}. If you had changed any of these (e.g. LEVELS in camera.ts), put your changes back: compare with git diff.`)
}

// ---------------------------------------------------------------------------------------------- write
const config = { folder, param, handle, out, render: renderRel, script: scriptName }
const kitDir = path.join(ROOT, folder)
const configImport = path.relative(kitDir, configPath).split(path.sep).join('/')

if (!dry) {
  mkdirSync(kitDir, { recursive: true })
  // Kit files: refreshed on update. showcases/ (your shot lists) only when it is missing.
  for (const entry of readdirSync(KIT)) {
    const from = path.join(KIT, entry)
    const to = path.join(kitDir, entry)
    if (entry === 'showcases' && existsSync(to)) continue
    cpSync(from, to, { recursive: true })
  }
  const configTs = path.join(kitDir, 'config.ts')
  writeFileSync(configTs, readFileSync(configTs, 'utf8').replace("'../../showcase.config.json'", `'${configImport.startsWith('.') ? configImport : `./${configImport}`}'`))
  mkdirSync(path.dirname(path.join(ROOT, renderRel)), { recursive: true })
  cpSync(RENDER, path.join(ROOT, renderRel))
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n')

  pkg.scripts = { ...pkg.scripts, [scriptName]: `node ${renderRel}` }
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

  const gitignore = path.join(ROOT, '.gitignore')
  const lines = existsSync(gitignore) ? readFileSync(gitignore, 'utf8').split('\n').map((l) => l.trim()) : []
  const top = out.split('/')[0]
  if (![top, `${top}/`, `/${top}`, `/${top}/`, out, `${out}/`, `/${out}/`].some((l) => lines.includes(l))) {
    writeFileSync(gitignore, (existsSync(gitignore) ? readFileSync(gitignore, 'utf8').replace(/\n?$/, '\n') : '') + `\n# Showcase videos\n/${out}/\n`)
    notes.push(`Added /${out}/ to .gitignore.`)
  }
}

// ---------------------------------------------------------------------------------------------- packages
const manager = existsSync(path.join(ROOT, 'pnpm-lock.yaml'))
  ? 'pnpm add -D'
  : existsSync(path.join(ROOT, 'yarn.lock'))
    ? 'yarn add -D'
    : existsSync(path.join(ROOT, 'bun.lockb')) || existsSync(path.join(ROOT, 'bun.lock'))
      ? 'bun add -d'
      : 'npm install -D'
const installed = (name) => {
  try {
    return JSON.parse(readFileSync(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version
  } catch {
    return null
  }
}
const missing = []
const deps = {}
if (allDeps.playwright) {
  const v = installed('playwright')
  deps.playwright = `${allDeps.playwright} (reused${v ? `, ${v} installed` : ', not installed yet: run the install'})`
  if (v && olderThan(v, 1, 45)) notes.push(`Playwright ${v} is older than 1.45 (needed for its fake clock). Ask before upgrading a pinned version.`)
} else if (allDeps['@playwright/test']) {
  // Same version as @playwright/test: they share the downloaded browsers.
  const v = installed('@playwright/test') ?? allDeps['@playwright/test'].replace(/^[\^~]/, '')
  missing.push(`playwright@${v}`)
  deps.playwright = `missing: matches @playwright/test ${v}`
} else {
  missing.push('playwright')
  deps.playwright = 'missing'
}
if (allDeps['ffmpeg-static']) deps['ffmpeg-static'] = `${allDeps['ffmpeg-static']} (reused)`
else {
  missing.push('ffmpeg-static')
  deps['ffmpeg-static'] = 'missing'
}

// ---------------------------------------------------------------------------------------------- report
const entry = ['main.tsx', 'main.jsx', 'index.tsx', 'index.jsx'].map((f) => `${srcDir}/${f}`).find((f) => existsSync(path.join(ROOT, f)))
const fromEntry = entry ? path.relative(path.dirname(path.join(ROOT, entry)), kitDir).split(path.sep).join('/') : null
const kitImport = fromEntry ? (fromEntry.startsWith('.') ? fromEntry : `./${fromEntry}`) : `./${folder.replace(`${srcDir}/`, '')}`

const report = {
  dryRun: dry,
  updated: Boolean(existing),
  config,
  choices: notes.filter((n) => n.startsWith('Chose')),
  packages: deps,
  installCommand: missing.length ? `${manager} ${missing.join(' ')}` : null,
  browsers: 'npx playwright install chromium',
  entryFile: entry ?? null,
  notes: notes.filter((n) => !n.startsWith('Chose')),
}
console.log(JSON.stringify(report, null, 2))
if (!args.json) console.log(`
${dry ? 'Would install' : existing ? 'Updated' : 'Installed'} the showcase kit in ${folder} (URL: ?${param}=<id>, renders to ${out}/).
${missing.length ? `Missing packages: ${report.installCommand}` : 'Packages: playwright and ffmpeg-static are already in package.json; reuse them.'}
Entry route (${entry ?? 'your entry file'}), next to anything already there:

  import { lazy, StrictMode, Suspense } from 'react'
  import { showcaseIdFromUrl } from '${kitImport}/route'
  const showcaseId = import.meta.env.DEV ? showcaseIdFromUrl() : null
  const Showcase = import.meta.env.DEV ? lazy(() => import('${kitImport}/Showcase')) : null
  …render(<StrictMode>{showcaseId && Showcase ? <Suspense><Showcase id={showcaseId} /></Suspense> : <App />}</StrictMode>)
`)

// ---------------------------------------------------------------------------------------------- helpers
function pick(options, free, what, why = () => null) {
  for (const option of options) {
    if (free(option)) {
      if (option !== options[0]) {
        const reason = why(options[0])
        notes.push(`Chose ${what} "${option}": "${options[0]}" is already taken${typeof reason === 'string' ? ` (${path.relative(ROOT, reason)})` : ''}.`)
      }
      return option
    }
  }
  fail(`No free ${what} among ${options.join(', ')}. Pass one explicitly.`)
}

function ours(file) {
  return readFileSync(file, 'utf8').includes(MARK)
}

function listSources(dir, skip) {
  const out = []
  const skipAbs = skip ? path.join(ROOT, skip) : null
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      if (name === 'node_modules' || name.startsWith('.') || name === 'dist' || name === 'build') continue
      const p = path.join(d, name)
      if (p === skipAbs) continue
      const s = statSync(p)
      if (s.isDirectory()) walk(p)
      else if (/\.(m?[jt]sx?|html|vue|svelte)$/.test(name) && s.size < 2_000_000) out.push(p)
    }
  }
  for (const d of ['src', 'app', 'pages', 'scripts']) if (isDir(path.join(dir, d))) walk(path.join(dir, d))
  for (const f of ['index.html']) if (existsSync(path.join(dir, f))) out.push(path.join(dir, f))
  return out
}

function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name)
    return isDir(p) ? listFiles(p, base) : [path.relative(base, p).split(path.sep).join('/')]
  })
}

function isDir(p) {
  return existsSync(p) && statSync(p).isDirectory()
}

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function olderThan(version, major, minor) {
  const [a, b] = version.split('.').map(Number)
  return a < major || (a === major && b < minor)
}

function parseArgs(list) {
  const result = {}
  for (let i = 0; i < list.length; i++) {
    if (!list[i].startsWith('--')) continue
    const key = list[i].slice(2)
    const next = list[i + 1]
    if (next === undefined || next.startsWith('--')) result[key] = true
    else {
      result[key] = next
      i++
    }
  }
  return result
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
