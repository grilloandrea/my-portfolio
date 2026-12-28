import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { profile } from '../src/content/profile.ts';
import { projects } from '../src/content/projects.ts';
import { renderSceneIllustration } from '../src/ui/assets.ts';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUTPUT = join(ROOT, 'public', 'og.png');
const FONT_DIR = join(ROOT, 'node_modules', '@fontsource-variable');

function fontDataUrl(packageName, fileName) {
  const bytes = readFileSync(join(FONT_DIR, packageName, 'files', fileName));
  return `data:font/woff2;base64,${bytes.toString('base64')}`;
}

function escapeHtml(value) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ??
      character,
  );
}

function buildHtml() {
  const fraunces = fontDataUrl('fraunces', 'fraunces-latin-wght-normal.woff2');
  const manrope = fontDataUrl('manrope', 'manrope-latin-wght-normal.woff2');
  const projectNames = projects.map((project) => project.title.split(' — ')[0]).join(' · ');

  return `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: 'Fraunces';
        src: url('${fraunces}') format('woff2');
        font-weight: 100 900;
        font-style: normal;
        font-display: block;
      }
      @font-face {
        font-family: 'Manrope';
        src: url('${manrope}') format('woff2');
        font-weight: 200 800;
        font-style: normal;
        font-display: block;
      }
      * { box-sizing: border-box; }
      html, body {
        width: 1200px;
        height: 630px;
        margin: 0;
        overflow: hidden;
        background: #f4efe5;
        color: #20302a;
        font-family: 'Manrope', sans-serif;
      }
      .card {
        position: relative;
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background: #f4efe5;
      }
      .art {
        position: absolute;
        inset: 0 0 0 47%;
        overflow: hidden;
        background: #dfe8e1;
        border-left: 1px solid rgb(32 48 42 / 14%);
      }
      .art svg {
        display: block;
        width: 100%;
        height: 100%;
      }
      .art::after {
        content: '';
        position: absolute;
        inset: 0;
        background: linear-gradient(90deg, #f4efe5 0%, rgb(244 239 229 / 0%) 24%);
      }
      .copy {
        position: relative;
        z-index: 1;
        display: flex;
        flex-direction: column;
        width: 60%;
        height: 100%;
        padding: 58px 48px 52px 68px;
      }
      .eyebrow {
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 0;
        color: #59665f;
        font-size: 15px;
        font-weight: 750;
        letter-spacing: 0.14em;
        text-transform: uppercase;
      }
      .eyebrow::before {
        content: '';
        width: 34px;
        height: 3px;
        border-radius: 999px;
        background: #c65f3d;
      }
      h1 {
        margin: 28px 0 0;
        font-family: 'Fraunces', Georgia, serif;
        font-size: 94px;
        font-weight: 600;
        line-height: 0.92;
        letter-spacing: -0.045em;
        font-variation-settings: 'SOFT' 45, 'WONK' 0;
      }
      .role {
        margin: 24px 0 0;
        font-size: 29px;
        font-weight: 650;
        line-height: 1.2;
        letter-spacing: -0.02em;
      }
      .location {
        margin: 10px 0 0;
        color: #59665f;
        font-size: 18px;
        font-weight: 550;
      }
      .projects {
        margin: auto 0 0;
        padding-top: 20px;
        border-top: 1px solid rgb(32 48 42 / 18%);
        color: #2f4a3d;
        font-size: 18px;
        font-weight: 650;
        line-height: 1.4;
      }
      .footer {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        margin-top: 14px;
        color: #59665f;
        font-size: 14px;
        font-weight: 600;
        letter-spacing: 0.02em;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <section class="copy">
        <p class="eyebrow">Atlante di fine estate · Portfolio</p>
        <h1>${escapeHtml(profile.name)}</h1>
        <p class="role">${escapeHtml(profile.role)}</p>
        <p class="location">${escapeHtml(profile.location)}</p>
        <p class="projects">${escapeHtml(projectNames)}</p>
        <div class="footer">
          <span>Progetti · Esperienze · CV</span>
          <span>2026</span>
        </div>
      </section>
      <section class="art" aria-hidden="true">${renderSceneIllustration()}</section>
    </main>
  </body>
</html>`;
}

async function main() {
  mkdirSync(join(ROOT, 'public'), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    await page.setContent(buildHtml(), { waitUntil: 'load' });
    await page.evaluate(() => globalThis.document.fonts.ready);
    await page.screenshot({ path: OUTPUT, type: 'png' });
  } finally {
    await browser.close();
  }
  console.log(`OG image generata: ${OUTPUT} (1200×630)`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
