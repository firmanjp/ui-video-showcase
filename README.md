# UI video showcase

A skill for Claude Code that turns a section of your website into a smooth product video.

You ask Claude Code for a video of a section (your pricing, your features, your hero). It places the
real section on a tilted 3D surface, moves a camera from part to part, keeps the part in view sharp
and softens the rest, and waits for each animation to finish before it moves on. Then it saves an
MP4 file, ready to post.

## 1. What it does

The same 3-card section, filmed in two styles:

| Elegant | Bold |
|---|---|
| ![The grid filmed in the Elegant style: a flat opening, then slow glides from left to right](media/features-elegant.gif) | ![The grid filmed in the Bold style: straight into the right card, steep angle, quick moves](media/features-bold.gif) |

A hero section, where the camera follows the page's own animation (headline, then illustration, then button):

![The hero filmed in the Showcase style](media/hero.gif)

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

## 3. Install

Run this once in your terminal:

```bash
git clone https://github.com/firmanjp/ui-video-showcase ~/.claude/skills/ui-video-showcase
```

**No git?** On this page, click the green **Code** button, then **Download ZIP**. Unzip it, rename
the folder to `ui-video-showcase`, and move it into the `.claude/skills` folder in your home folder
(create the folder if it is missing). On a Mac, press Cmd+Shift+. in Finder to see hidden folders
such as `.claude`.

Restart Claude Code afterwards. That's it.

## 4. How to use it

1. **Open Claude Code in your project.** In the terminal, go to your website's folder and type `claude`
   (or open the folder in the Claude desktop app).
2. **Ask for a video.** For example: *"Make a showcase video of my pricing section."*
   The first time, Claude sets things up in your project (a small `src/stage` folder and a render
   script) and installs two helper tools: Playwright (a browser that runs without a window) and
   ffmpeg (which makes the video file).
3. **Pick a style.** Claude suggests a style that suits your section and asks where the camera
   should start. Pick one of the four styles below, or describe what you want in your own words.
4. **Preview.** Claude starts your website and gives you a link like
   `http://localhost:5173/?stage=pricing`. Open it in your browser to watch the camera move.
   Press **R** to replay. A wide browser window (16:9) looks most like the final video.
5. **Adjust.** Tell Claude what to change, in plain words: *"slower"*, *"less tilt"*,
   *"start on the right card"*, *"stay longer on the chart"*. Preview again.
6. **Render.** Say *"render it"*. Claude makes the video. A 15-second video takes about a minute
   or two.

**Where are my videos?** In a `recordings` folder inside your project, for example
`recordings/pricing.mp4`, or `recordings/pricing-web/` for a web version. Claude also tells you the
exact file names when it's done.

## 5. Example requests

Copy any of these and change the details:

- *"Make a showcase video of my pricing section, Elegant style."*
- *"Record my features grid in the Bold style."*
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

**The four ready-made styles:**

| Style | In short | Good for |
|---|---|---|
| **Elegant** | medium zoom, subtle tilt, calm, soft blur, from the left, flat opening | calm brands, content-heavy sections |
| **Bold** | close zoom, dramatic tilt, snappy, strong blur, from the right, straight into detail | launches, social media |
| **Showcase** | medium zoom, medium tilt, normal speed, soft blur, zig-zag from the top left | a clear tour of every part |
| **Spotlight** | close zoom, medium tilt, calm, strong blur, one part only | heroes, a single feature |

## 7. Output

There are three output presets. A preset is a set of video settings made for one place where the
video will be shown. Just tell Claude where the video is going.

| Preset | You get | Use it for |
|---|---|---|
| **social** | `name.mp4` (1920×1080, 60 frames per second) and `name-master.mp4` (same, higher quality, bigger file) | LinkedIn, Instagram, YouTube, presentations, Slack. Keep the master as your archive copy or for a video editor. |
| **x** | `name-x.mp4` (1920×1080, 30 frames per second) | X (Twitter). X re-compresses every video; this file is made the way X likes it, so it stays sharp. |
| **web** | a folder, `name-web`, with small video files, a preview picture and ready-to-paste code | Your own website: product pages, landing pages. |

Say *"render it"* for `social`, *"make a version for X"* for `x`, or *"make a web version"* for `web`.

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

## 8. Troubleshooting

**The video is blank or shows an error message.** The preview page could not find your section.
Open the preview link in your browser and tell Claude what you see there.

**The camera stays on one part for about 20 seconds.** That part never said "I'm done". Ask Claude:
*"the camera waits too long on the chart card"*. It will check the signal for that part.

**My cards don't animate in the video.** Many cards only animate when you hover over them. Ask Claude
to make them play on the video stage. Your real website keeps working the same way.

**A line or border looks blurry between cards.** Shared borders get blurred with the cards. Ask
Claude to *"draw the grid lines above the cards on the stage"*.

**The render stops with "No server answered".** Your website's preview server isn't running. Ask
Claude to start it, or to render with the server included.

**The render fails the first time, then works.** A preview server that was just started can be slow
to load the first page. The render already retries once; if it still fails, run it again.

**I see stripes (banding) in dark gradients.** Video files have fewer colour steps than your screen.
Ask Claude to *"add dithering to the gradient"* (a tiny bit of invisible noise that hides the stripes).

**The animation in the video doesn't match my website.** Ask Claude to compare the preview with the
website. Sometimes a card's own animation has a small bug that only shows on the video stage.

## 9. How to update

New versions add features and fix problems. To get the latest version, run this in your terminal:

```bash
cd ~/.claude/skills/ui-video-showcase && git pull
```

**Installed with the ZIP?** Download the ZIP again, and replace the old `ui-video-showcase` folder
with the new one.

**Get told about new versions:** on this project's GitHub page, click **Watch**, then **Custom**, tick
**Releases**, and click **Apply**. GitHub will email you when a new version comes out. What changed
in each version is in [CHANGELOG.md](CHANGELOG.md).

## For developers

- `SKILL.md`: the workflow Claude follows. `references/`: camera numbers and presets, depth of field,
  story beats (`storyDone`, timeline moments), encoding, pitfalls.
- `templates/stage/`: the React stage kit copied into a project. `scripts/render.mjs`: the renderer
  (Playwright fake clock, frozen CDP animation timeline, 2× capture, lanczos downscale, ffmpeg-static).
- `examples/demo/`: a Vite + React app with the kit installed. `cd examples/demo && npm install && npm run dev`,
  then open `/?stage=features-elegant`, `/?stage=features-bold` or `/?stage=hero`.
  Render: `npm run render:video -- --stage hero --url http://localhost:5173/`.

MIT license. The demo uses Space Grotesk (SIL Open Font License).
