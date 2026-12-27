import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT_DIR = join(ROOT, 'artifacts', 'lighthouse');
const REPORT_BASE = join(OUT_DIR, 'mobile');
const PREVIEW_PORT = 4183;
const LOCAL_URL = `http://127.0.0.1:${PREVIEW_PORT}/`;

const TARGETS = {
  performance: 85,
  accessibility: 95,
  'best-practices': 95,
  seo: 95,
};

const CATEGORY_LABELS = {
  performance: 'Performance',
  accessibility: 'Accessibility',
  'best-practices': 'Best Practices',
  seo: 'SEO',
};

function parseArgs(argv) {
  const allowed = new Set();
  let help = false;
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('--allow=')) {
      for (const name of arg.slice('--allow='.length).split(',')) {
        const key = name.trim();
        if (key === '') {
          continue;
        }
        if (!(key in TARGETS)) {
          throw new Error(`Categoria sconosciuta in --allow: "${key}"`);
        }
        allowed.add(key);
      }
    } else {
      throw new Error(`Argomento non riconosciuto: ${arg}`);
    }
  }
  return { allowed, help };
}

function printHelp() {
  console.log(`Uso: node scripts/lighthouse.mjs [--allow=performance,seo]

Esegue Lighthouse (emulazione mobile) contro la build locale servita da
\`vite preview\` e salva i report in artifacts/lighthouse/.
  --allow=<categorie>  categorie sotto target accettate come deviazioni
                       documentate in docs/STATUS.md (separate da virgola).
Senza --allow tutte le categorie devono raggiungere i target:
  Performance >= ${TARGETS.performance}, Accessibility >= ${TARGETS.accessibility}, Best Practices >= ${TARGETS['best-practices']}, SEO >= ${TARGETS.seo}.`);
}

function findBrowser() {
  const envPath = process.env.CHROME_PATH?.trim();
  if (envPath && existsSync(envPath)) {
    return envPath;
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe'),
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
            '/usr/bin/microsoft-edge-stable',
            '/snap/bin/chromium',
          ];

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }

  // Fallback: Chromium installato da Playwright (npx playwright install chromium).
  try {
    const playwrightPath = chromium.executablePath();
    if (playwrightPath && existsSync(playwrightPath)) {
      return playwrightPath;
    }
  } catch {
    // Nessun browser Playwright disponibile.
  }
  return null;
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) {
        return;
      }
    } catch {
      // Server non ancora pronto.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  throw new Error(`Preview non pronta entro ${timeoutMs} ms: ${url}`);
}

function formatTable(rows) {
  const header = ['Categoria', 'Punteggio', 'Target', 'Esito'];
  const widths = header.map((cell, index) =>
    Math.max(cell.length, ...rows.map((row) => row[index].length)),
  );
  const line = (cells) =>
    cells
      .map((cell, index) => cell.padEnd(widths[index]))
      .join('  ')
      .trimEnd();
  return [
    line(header),
    widths.map((width) => '-'.repeat(width)).join('  '),
    ...rows.map((row) => line(row)),
  ].join('\n');
}

async function main() {
  const { allowed, help } = parseArgs(process.argv.slice(2));
  if (help) {
    printHelp();
    return;
  }

  if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
    throw new Error('Build di produzione assente in dist/: esegui prima "npm run build".');
  }

  const browserPath = findBrowser();
  if (!browserPath) {
    throw new Error(
      'Nessun browser Chrome/Edge/Chromium trovato. Installa Chrome/Edge, imposta CHROME_PATH oppure esegui "npx playwright install chromium".',
    );
  }

  const externalUrl = process.env.LIGHTHOUSE_URL?.trim();
  const url = externalUrl || LOCAL_URL;
  let preview = null;

  try {
    if (!externalUrl) {
      preview = spawn(
        process.execPath,
        [
          join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
          'preview',
          '--port',
          String(PREVIEW_PORT),
          '--strictPort',
          '--host',
          '127.0.0.1',
          '--bypass-lock',
        ],
        { cwd: ROOT, stdio: 'ignore', windowsHide: true },
      );
      await waitForServer(url, 20_000);
    }

    mkdirSync(OUT_DIR, { recursive: true });
    rmSync(`${REPORT_BASE}.report.json`, { force: true });
    rmSync(`${REPORT_BASE}.report.html`, { force: true });

    const lighthouseCli = join(ROOT, 'node_modules', 'lighthouse', 'cli', 'index.js');
    const result = spawnSync(
      process.execPath,
      [
        lighthouseCli,
        url,
        `--only-categories=${Object.keys(TARGETS).join(',')}`,
        '--output=json',
        '--output=html',
        `--output-path=${REPORT_BASE}`,
        '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage --enable-unsafe-swiftshader',
        '--quiet',
      ],
      {
        cwd: ROOT,
        env: { ...process.env, CHROME_PATH: browserPath },
        encoding: 'utf8',
        timeout: 240_000,
        windowsHide: true,
      },
    );

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      const details = [result.stderr, result.stdout].filter(Boolean).join('\n').trim();
      throw new Error(`Lighthouse terminato con codice ${result.status}.\n${details}`);
    }

    const jsonPath = `${REPORT_BASE}.report.json`;
    const htmlPath = `${REPORT_BASE}.report.html`;
    const report = JSON.parse(readFileSync(jsonPath, 'utf8'));

    const rows = [];
    const below = [];
    for (const key of Object.keys(TARGETS)) {
      const score = report.categories[key]?.score;
      const value = typeof score === 'number' ? Math.round(score * 100) : null;
      const target = TARGETS[key];
      const ok = value !== null && value >= target;
      const status = ok
        ? 'ok'
        : allowed.has(key)
          ? 'sotto target (deviazione documentata)'
          : 'SOTTO TARGET';
      rows.push([
        CATEGORY_LABELS[key],
        value === null ? 'n/d' : String(value),
        String(target),
        status,
      ]);
      if (!ok) {
        below.push({ key, value, allowed: allowed.has(key) });
      }
    }

    const metricIds = [
      'first-contentful-paint',
      'largest-contentful-paint',
      'total-blocking-time',
      'cumulative-layout-shift',
      'speed-index',
    ];
    const metrics = metricIds
      .map((id) => {
        const audit = report.audits[id];
        return audit?.displayValue ? `${audit.title}: ${audit.displayValue}` : null;
      })
      .filter(Boolean);

    console.log(`Lighthouse mobile — ${url}`);
    console.log(`Browser: ${browserPath}${externalUrl ? '' : ' (preview locale)'}`);
    console.log(formatTable(rows));
    if (metrics.length > 0) {
      console.log(metrics.join(' · '));
    }
    console.log(`Report: ${htmlPath}`);
    console.log(`Report: ${jsonPath}`);

    const blocking = below.filter((entry) => !entry.allowed);
    if (blocking.length > 0) {
      console.error(
        `Categorie sotto target non consentite: ${blocking
          .map((entry) => `${entry.key}=${entry.value ?? 'n/d'} (target ${TARGETS[entry.key]})`)
          .join(', ')}`,
      );
      process.exitCode = 1;
      return;
    }
    if (below.length > 0) {
      console.log(
        `Deviazioni accettate via --allow: ${below.map((entry) => entry.key).join(', ')} (motivazioni in docs/STATUS.md).`,
      );
    }
  } finally {
    if (preview) {
      preview.kill();
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
