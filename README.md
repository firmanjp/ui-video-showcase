# UI video showcase

A skill for Claude Code that turns a section of your website into a smooth product video.

You ask Claude Code for a video of a section (your pricing, your features, your hero). It places the
real section on a tilted 3D surface, moves a camera from part to part, keeps the part in view sharp
and softens the rest, and waits for each animation to finish before it moves on. Then it saves an
MP4 file, ready to post.

A **section** is one block of a web page, such as a pricing table or a row of feature cards.
The **hero** is the big top part of a page, with the main headline and button.

## Quick start

1. **Install the skill.** Run this once in your terminal:

   ```bash
   npx skills add firmanjp/ui-video-showcase -g -a claude-code
   ```

   No terminal? Ask Claude Code instead (see [Install](#3-install)).
2. **Open your project in Claude Code.** Restart Claude Code first, so it sees the new skill.
3. **Ask for a video.** For example: *"Make a showcase video of my pricing section."*

## 1. What it does

The same 3-card section, filmed in two styles:

| Elegant | Bold |
|---|---|
| ![The grid filmed in the Elegant style: a flat opening, then slow glides from left to right](media/features-elegant.gif) | ![The grid filmed in the Bold style: straight into the right card, steep angle, quick moves](media/features-bold.gif) |

A hero section, where the camera follows the page's own animation (headline, then illustration, then button):

![The hero filmed in the Showcase style](media/hero.gif)

The Trailer style: quick cuts between close-ups, then the whole section.

![The grid filmed in the Trailer style: steep close-ups that cut from card to card, with a soft focus](media/features-trailer.gif)

These are small GIF previews. The real videos are sharp 1920×1080 MP4 files at 60 or 30 frames per second.

- **It films your real website.** Not a screenshot, not a mock-up. Your fonts, colours and animations, exactly as they are.
- **No screen recording.** The video is made frame by frame, so it never stutters and looks the same every time.
- **Every video can look different.** You pick the zoom, the angle, the speed, the blur and where the camera starts.
- **Your website does not change.** The video setup only runs on your computer, on a special preview page.

## 2. Requirements

- **Claude Code**, the coding assistant from Anthropic, in the terminal, desktop app or your code editor.
- **A website built with React.** React is a popular tool for building websites. If your project
  has a `package.json` file that mentions `react`, you are set. (This first version only supports React.)
- **Node.js**, the program that runs JavaScript on your computer. Get it from [nodejs.org](https://nodejs.org) (version 18 or newer).

**Limits, for now:**

- **React websites only.** It films web pages built with React. It can't film native apps, such as
  iPhone apps made with Swift, or Android apps.
- **All videos are 16:9** (1920×1080, the shape of a widescreen TV). There are no square or vertical
  videos yet. If you're leaving a space for the video on a website, make that space 16:9 too.
- **Tested on macOS, with React websites built with Vite** (a common tool for starting React
  projects). Next.js websites and Windows aren't tested yet: they may need extra steps, so tell
  Claude your setup.

## 3. Install

**One command.** Run this once in your terminal:

```bash
npx skills add firmanjp/ui-video-showcase -g -a claude-code
```

It uses [skills](https://github.com/vercel-labs/skills), a small installer for agent skills, and
puts the skill in `~/.claude/skills/ui-video-showcase`. You only need Node.js.

**No terminal.** Open Claude Code and ask:

> Install the skill from https://github.com/firmanjp/ui-video-showcase

Claude downloads it into the same folder and tells you when it's done. Allow the steps it asks for.

**With git.** If you'd rather have a git copy you can `git pull`:

```bash
git clone https://github.com/firmanjp/ui-video-showcase ~/.claude/skills/ui-video-showcase
```

**No git?** On this page, click the green **Code** button, then **Download ZIP**. Unzip it, rename
the folder to `ui-video-showcase`, and move it into the `.claude/skills` folder in your home folder
(create the folder if it is missing). On a Mac, press Cmd+Shift+. in Finder to see hidden folders
such as `.claude`.

Restart Claude Code afterwards. That's it.

**Check that it worked.** In a new Claude Code session, ask: *"Do you have the ui-video-showcase
skill?"* Claude should answer yes and say what the skill does. If it says no, restart Claude Code
and ask again.

## 4. How to use it

1. **Open Claude Code in your project.** In the terminal, go to your website's folder and type `claude`
   (or open the folder in the Claude desktop app).
2. **Ask for a video.** For example: *"Make a showcase video of my pricing section."*
   The first time, Claude sets things up in your project: a small `src/showcase` folder, a render
   script and a settings file, `showcase.config.json`. It also adds two helper tools if your project
   doesn't have them yet: Playwright (a browser that runs without a window) and ffmpeg (which makes
   the video file). If your project already uses one of these names, Claude picks another one and
   tells you, so nothing you already have is replaced.
3. **Pick a style.** Claude suggests a style that suits your section and asks where the camera
   should start. Pick one of the five styles below, or describe what you want in your own words.
   For a hero, the order follows the hero's own animation, so Claude asks whether to open on the
   whole hero or straight on its first part instead.
4. **Preview.** Claude starts your website and gives you a link like
   `http://localhost:5173/?showcase=pricing`. Open it in your browser to watch the camera move.
   Press **R** to replay. A wide browser window (16:9) looks most like the final video.
   For the Trailer style, ask for a **draft** instead: a small, quick video. Trailers can be too heavy
   to play smoothly in the browser, so the preview can stutter where the video doesn't.
5. **Adjust.** Tell Claude what to change, in plain words: *"slower"*, *"less tilt"*,
   *"start on the right card"*, *"stay longer on the chart"*. Preview again.
6. **Render.** Say *"render it"*. Claude makes the video. A 15-second video takes a few minutes.

**Where are my videos?** In a `recordings/showcase` folder inside your project, for example
`recordings/showcase/pricing.mp4`, or `recordings/showcase/pricing-web/` for a web version. Claude
also tells you the exact file names when it's done. A new video never replaces one that's already
there: Claude asks you first.

## 5. Example requests

Copy any of these and change the details:

- *"Make a showcase video of my pricing section, Elegant style."*
- *"Record my features grid in the Bold style."*
- *"Make a trailer of my app's dashboard, a cut every 2 seconds."*
- *"Show me a quick draft of the trailer first."*
- *"The third shot is too short to read. Fix it and render only that shot."*
- *"Start from the left with a dramatic tilt, zoom in but not too far."*
- *"Record my hero, move to the illustration after the headline appears."*
- *"Make a video of my hero that only focuses on the signup form."*
- *"Same video, but start in the bottom left corner and go a bit slower."*
- *"Less blur on the cards that aren't in focus."*
- *"Open straight on the first card instead of the full section."*
- *"Make a version for X (Twitter)."*
- *"Make a web version of my hero video for my landing page."*
- *"Make a web version of the pricing video, 30 frames per second so the files are smaller."*
- *"Make a web version that doesn't loop."*
- *"Make a self-playing demo of the home screen with a fake cursor that taps through Search, Filters
  and Save, only in the video. Then make a Showcase video of it."*
- *"Add the video from ~/projects/app/recordings/showcase/hero-web to this landing page, in place of the
  16:9 placeholder."*

## 6. Camera cheat sheet

You can mention any of these in your request. "A bit more" and "a bit less" work too
(for example *"dramatic tilt, but a bit less"*).

| Setting | Options | What it looks like |
|---|---|---|
| **Zoom** | wide | The part in view, with plenty of the section around it. |
| | medium | The part fills most of the screen. |
| | close | The part fills the screen. |
| **Tilt** (angle) | subtle | Almost flat, a hint of depth. |
| | medium | Clearly 3D, still easy to read. |
| | dramatic | Steep and cinematic. |
| **Movement** (speed and energy) | calm | Slow, smooth glides and longer pauses. |
| | normal | Balanced. |
| | snappy | Quick, energetic moves. |
| **Focus blur** (depth of field: the part in view stays sharp, the rest goes soft) | off | Everything stays sharp. |
| | soft | The rest is gently blurred. |
| | strong | The rest is clearly blurred, all eyes on one part. |
| **Start from** | left, right, top, bottom, centre, or a corner | Where the camera begins its tour. |
| **Path** | in order | Row by row, always in the same direction, like reading. |
| | zig-zag | Back and forth, row by row, like a snake. |
| | single focus | Only one part: push in, stay, pull back. |
| **Opening and closing** | flat full view | Starts (or ends) on the whole section, straight on. |
| | straight into detail | Starts (or ends) already close up on a part. |

**The five ready-made styles:**

| Style | In short | Good for |
|---|---|---|
| **Elegant** | medium zoom, subtle tilt, calm, soft blur, from the left, flat opening | calm brands, content-heavy sections |
| **Bold** | close zoom, dramatic tilt, snappy, strong blur, from the right, straight into detail | launches, social media |
| **Showcase** | medium zoom, medium tilt, normal speed, soft blur, zig-zag from the top left | a clear tour of every part |
| **Spotlight** | close zoom, medium tilt, calm, strong blur, one part only | heroes, a single feature |
| **Trailer** | hard cuts on a beat, steep close-ups, soft focus like a camera lens, a longer last shot | product UI (dashboards, web apps, app screens), launches, teasers |

**When to pick Trailer.** We recommend it for product UI: dashboards, web apps and app screens, where every
shot shows a part of one product. It works on bento grids (rows of feature cards) too, but there Elegant,
Bold or Showcase are usually a better fit: each card tells its own story, and needs more time than a quick
cut gives it.

**Trailer works a little differently.** The other styles glide one camera through your section and wait
for each animation. Trailer jumps from close-up to close-up on a steady beat, a new shot every 2.2
seconds. The camera never stands still, and the angle switches sides with every shot. You can ask for
faster or slower cuts, or tell Claude the tempo of your music (*"match it to 120 BPM"*). The zoom, tilt,
blur and start settings above work here too, with stronger numbers.

## 7. Output

There are three output presets. A preset is a set of video settings made for one place where the
video will be shown. Just tell Claude where the video is going.

| Preset | You get | Use it for |
|---|---|---|
| **social** | `name.mp4` (1920×1080, 60 frames per second) and `name-master.mp4` (same, higher quality, bigger file) | LinkedIn, Instagram, YouTube, presentations, Slack. Keep the master as your archive copy or for a video editor. |
| **x** | `name-x.mp4` (1920×1080, 30 frames per second) | X (Twitter). X re-compresses every video; this file is made the way X likes it, so it stays sharp. |
| **web** | a folder, `name-web`, with small video files, a preview picture and ready-to-paste code | Your own website: product pages, landing pages. |

Say *"render it"* for `social`, *"make a version for X"* for `x`, or *"make a web version"* for `web`.

Need it larger, for a big screen or for editing? Ask for a **1440p master**: `name-master-1440p.mp4`
(2560×1440, 60 frames per second), made in place of the usual master.

Want a quick look first? Ask for a **draft**: a smaller video (1280×720, 30 frames per second), named
`name-draft.mp4`, that is ready much sooner. You can also ask for a draft of a single shot. A new draft
replaces the old one; your finished videos are never replaced without asking.

### Use it on your website

The `web` preset makes videos that are light enough to sit on a web page and play by themselves,
like a moving picture. In the `name-web` folder you get:

- **Two video formats.** AV1 (a newer format that makes the smallest files) and MP4 (plays everywhere).
  Each browser picks the first one it can play.
- **Two sizes.** 1280×720 for phones and small screens, 1920×1080 for large and sharp screens.
  The page picks the right one by itself.
- **A poster.** A still picture of the first frame, shown until the video starts, so visitors
  never see an empty box.
- **`embed.html`.** A small web page with the code to copy into your own page.
- **`NameVideo.tsx`.** The same thing as a React component.

The video plays muted and loops without a visible jump. It only loads when a visitor scrolls near it,
and it pauses when it's off screen, so it doesn't slow your page down. Visitors who turned on
"reduce motion" in their settings see the poster instead of the video.

A 10-second video is about half a megabyte; a 20-second one is about 1 to 2 megabytes.

**To add it to your site:**

1. Copy the `name-web` folder into your site's public folder, for example `public/videos/`.
2. In a React site, copy `NameVideo.tsx` into your components and use it:

   ```tsx
   import HeroVideo from './HeroVideo'

   <HeroVideo src="/videos/hero-web/" />
   ```

   On any other website, open `embed.html`, and copy the `<video>` tag and the `<script>` below it
   into your page.

Or just ask Claude: *"Add the hero web video to my landing page, under the headline."*

### How to watch your web video

- **Quick look:** open one of the `.mp4` files in the `name-web` folder, for example
  `hero-1080.mp4`. It plays in QuickTime or any video player.
- **See it like on a real page:** ask Claude *"Open the hero embed.html through a local server"*.
  A local server is a small web server that runs only on your computer. Claude starts it and gives
  you a link. Then you can check what visitors will see: the video plays by itself, loops, and pauses
  when you scroll it off screen.

Double-clicking `embed.html` opens it straight from your disk, not through a server. Browsers treat
pages opened that way differently, so the video may not load, loop or pause like it will on your site.

## 8. Good to know

### Showing an interaction

Want a video of your app being used, like someone tapping through a screen? The skill moves the
camera, but it doesn't click or type for you. The interaction has to play by itself in the video.

Claude can build that for you. It runs only on the video page, so your real website doesn't change.
For example:

- *"Make a self-playing demo of the home screen with a fake cursor that taps through Search,
  Filters and Save, only in the video."*

Then ask for the video as usual.

### Make the video in one project, use it in another

Often the product and the marketing website are two separate projects. That's fine:

1. Open Claude Code in the **product** project and make the video with the `web` preset.
2. Open Claude Code in the **website** project and ask it to add the video, for example:
   *"Add the video from ~/projects/app/recordings/showcase/hero-web to the landing page. Replace the 16:9
   placeholder under the headline."*

Claude copies the `hero-web` folder into the website and adds the video in place of the placeholder.

### Working in a team or client repo

The first time, the skill adds a few files to the project: a `src/showcase` folder (the video page),
a render script and a settings file, plus two helper tools if the project doesn't have them yet.
They only run on your computer and never show on the live site, but your teammates or client will
see them in the code. Two easy options:

- **Make the video on a separate branch** (a copy of the code where you can try things without
  touching the main version). Ask Claude: *"Make a new branch for the video work."*
- **Remove the kit when you're done.** Ask Claude: *"Remove the video showcase kit from this project,
  but keep the videos."*

### Known issues

- **Faint box around the focused part in heroes.** With focus blur on a hero, a slightly lighter box
  can show around the part in focus.
- **Short pause in Chrome at each loop.** When a web video loops, Chrome can hold 2–3 frames before
  it starts again.
- **16:9 only, for now.** Square and vertical videos aren't supported yet.

## 9. Troubleshooting

**The Trailer preview stutters, or a shot shows up late.** That's only the live preview, which is heavy
for the browser. Ask Claude for a draft and look at that instead.

**The Trailer preview starts with an empty screen.** Wait a few seconds: one of the first shots starts in
the middle of its animation, and that has to play first. The empty seconds are never in the video.

**Rendering is very slow.** Claude uses your graphics card when it can. If the render says *"Drawing on the
processor"*, ask Claude to install Playwright's full Chromium browser (`npx playwright install chromium`).

**The video is blank or shows an error message.** The preview page could not find your section.
Open the preview link in your browser and tell Claude what you see there.

**The camera stays on one part for about 20 seconds.** That part never said "I'm done". Ask Claude:
*"the camera waits too long on the chart card"*. It will check the signal for that part.

**My cards don't animate in the video.** Many cards only animate when you hover over them. Ask Claude
to make them play on the video page. Your real website keeps working the same way.

**My section stops or never starts in the video.** Many sections start when you scroll to them, or
pause when they leave the screen. When the camera zooms in, parts of the section leave the screen.
Ask Claude to *"make the section count as visible in the video"*. Your real website keeps working
the same way.

**The animation is already over when the camera gets there.** The camera first shows the whole
section, then glides to the first part (about 3 seconds in the Showcase style). Ask Claude to
*"start the hero's animation when the camera arrives"*, or to *"open straight on the first part"*.

**A line or border looks blurry between cards.** Shared borders get blurred with the cards. Ask
Claude to *"draw the grid lines above the cards in the video"*.

**The render stops and lists files that "already exist".** A video with that name is already there,
and Claude never replaces a video without asking. Say *"replace it"*, or *"keep both"* to get a new
file name.

**The render stops with "No server answered".** Your website's preview server isn't running. Ask
Claude to start it, or to render with the server included.

**The render fails the first time, then works.** A preview server that was just started can be slow
to load the first page. The render already retries once; if it still fails, run it again.

**I see stripes (banding) in soft gradients.** Drafts can show them; the final video is smoothed. If the final
video still has them, your kit may be older than version 2.2: ask Claude to *"update the video showcase kit in
this project"*. Websites like LinkedIn and X compress videos again, which can bring some stripes back.

**The render says a shadow is cut short.** A very soft shadow comes out smaller than on your website when the
camera is close. Most are fixed by themselves; the ones named in the message are not. Ask Claude to *"draw that
shadow as its own element"*.

**The animation in the video doesn't match my website.** Ask Claude to compare the preview with the
website. Sometimes a card's own animation has a small bug that only shows on the video page.

**I want to see what the camera aims at.** Ask Claude for the debug view: the preview link with
`&debug=1` at the end draws a box around every part the camera visits, with its name.

## 10. How to update

New versions add features and fix problems. To get the latest version, run the command that
matches how you installed it.

**Installed with one command (`npx skills add`):**

```bash
npx skills update ui-video-showcase -g
```

**Installed with git, or by asking Claude Code:**

```bash
cd ~/.claude/skills/ui-video-showcase && git pull
```

**Installed with the ZIP?** Download the ZIP again, and replace the old `ui-video-showcase` folder
with the new one.

**Then update your projects.** Each project has its own copy of the video kit, so it stays on the old
version until you update it. Open the project in Claude Code and ask: *"Update the video showcase kit in
this project."* Your shot lists and finished videos are kept.

**Updating from version 1?** Version 2 renamed the kit from "stage" to "showcase". After updating
the skill, ask Claude in each project that uses it: *"Upgrade the video showcase kit to version 2."*
The preview link changes from `?stage=` to `?showcase=`, and new videos go to
`recordings/showcase/`. See [CHANGELOG.md](CHANGELOG.md).

**Get told about new versions:** on this project's GitHub page, click **Watch**, then **Custom**, tick
**Releases**, and click **Apply**. GitHub will email you when a new version comes out. What changed
in each version is in [CHANGELOG.md](CHANGELOG.md).

## For developers

- `SKILL.md`: the workflow Claude follows. `references/`: camera numbers and presets, depth of field,
  story beats (`storyDone`, timeline moments), the Trailer style, encoding, pitfalls.
- `templates/showcase/`: the React kit copied into a project. `templates/example.shots.ts`: a shot
  list to start from (not copied). `scripts/install.mjs`: installs or updates the kit, picks free
  names, writes `showcase.config.json`, checks the packages. `scripts/render.mjs`: the renderer
  (Playwright fake clock, frozen CDP animation timeline, 2× capture on the GPU when there is one, lanczos
  downscale, ffmpeg-static).
- `examples/demo/`: a Vite + React app with the kit installed. `cd examples/demo && npm install && npm run dev`,
  then open `/?showcase=features-elegant`, `/?showcase=features-bold`, `/?showcase=hero`,
  `/?showcase=features-trailer` or `/?showcase=hero-trailer`.
  Render: `npm run render:video -- --showcase hero --url http://localhost:5173/`.
- `tests/collisions.mjs`: installs the kit into a copy of `tests/collision-fixture/project` (a project
  that already has its own `src/stage/`, `?stage=`, a global `Window.__stage`, a `src/showcase/`
  folder, videos and pinned packages), typechecks, builds and films a hero with a delayed timeline.
  Run `node tests/collisions.mjs` after `npm install` in `examples/demo` (it borrows its packages).

MIT license. The demo uses Space Grotesk (SIL Open Font License).

Not affiliated with Anthropic.
