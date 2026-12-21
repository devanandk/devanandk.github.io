#!/usr/bin/env node
// Re-renders the still images of the room from the live scene:
//   assets/images/room-day.webp, room-night.webp (placeholders and the plain view)
//   assets/images/og-card.jpg (link preview card, 1200x630)
//
// Needs a local server on the repo root, playwright-core, a Chromium binary and ffmpeg:
//   python3 -m http.server 8765            (in the repo root)
//   npm install --no-save playwright-core  (in tools/)
//   CHROME=/path/to/chrome node render-stills.cjs
const { execFileSync } = require('child_process');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const IMAGES = path.join(__dirname, '..', 'assets', 'images');
// main keeps its layout (visibility, not display) so the scroll position still reads as the desk view
const HIDE_ALL = '.bar,.timeline,.scrim,.pins,.loading{display:none!important} main{visibility:hidden!important}';
const CARD = '.bar__tools,.pins,.timeline,.actions,.hint{display:none!important} .ch--hero{padding-top:4.75rem!important} .ch--hero h1{font-size:3.3rem!important} .ch--hero .lede{max-width:30rem!important;font-size:0!important} .ch--hero .lede::after{content:"14 years in enterprise software, 10 in banking. Spec-driven, test-driven, agentic engineering.";font-size:1.3rem;line-height:1.5;display:block;margin-top:1.3rem}';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: (process.env.CHROME_ARGS || '--use-gl=angle --ignore-gpu-blocklist').split(' ') });
  const shoot = async ({ width, height, theme, css, out, encode }) => {
    const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(BASE + 'index.html');
    await page.waitForSelector('html.room-ready', { timeout: 120000 });
    await page.addStyleTag({ content: css });
    await page.waitForTimeout(5000);
    const png = path.join(os.tmpdir(), `still-${Date.now()}.png`);
    await page.screenshot({ path: png });
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', png, ...encode, path.join(IMAGES, out)]);
    console.log('wrote', out);
    await ctx.close();
  };
  await shoot({ width: 1600, height: 900, theme: 'light', css: HIDE_ALL, out: 'room-day.webp', encode: ['-c:v', 'libwebp', '-quality', '80'] });
  await shoot({ width: 1600, height: 900, theme: 'dark', css: HIDE_ALL, out: 'room-night.webp', encode: ['-c:v', 'libwebp', '-quality', '80'] });
  await shoot({ width: 1200, height: 630, theme: 'light', css: CARD, out: 'og-card.jpg', encode: ['-q:v', '3'] });
  await browser.close();
})();
