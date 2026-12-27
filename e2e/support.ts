import { createRequire } from 'node:module';
import { test as base, expect, type Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const AXE_PATH = require.resolve('axe-core/axe.min.js');

export const STOPS = ['hero', 'about', 'experience', 'projects', 'contact'] as const;

export const PROJECT_SLUGS = [
  'taccuino-di-viaggio',
  'scaletta',
  'erbario-di-quartiere',
  'trame',
] as const;

export const CATEGORY_FILTERS = [
  { value: 'web-app', label: 'Web app', slug: 'taccuino-di-viaggio' },
  { value: 'app', label: 'App installabile', slug: 'erbario-di-quartiere' },
  { value: 'tool', label: 'Strumento', slug: 'scaletta' },
  { value: 'experiment', label: 'Esperimento', slug: 'trame' },
] as const;

export interface ConsoleGuard {
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

// Messaggi diagnostici del driver GL di Chromium headless (SwiftShader): rumore
// dell'ambiente di test, non output dell'applicazione.
const BROWSER_NOISE = [/^\[\.WebGL-[0-9a-fx]+\]GL Driver Message\b/];

export const test = base.extend<{ consoleGuard: ConsoleGuard }>({
  consoleGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      page.on('console', (message) => {
        const text = message.text();
        if (message.type() === 'error') {
          errors.push(text);
          return;
        }
        if (message.type() === 'warning' && !BROWSER_NOISE.some((pattern) => pattern.test(text))) {
          warnings.push(text);
        }
      });
      page.on('pageerror', (error) => {
        errors.push(`pageerror: ${error.message}`);
      });

      const guard: ConsoleGuard = { errors, warnings };
      await use(guard);

      expect(errors, `Errori console imprevisti:\n${errors.join('\n')}`).toEqual([]);
      expect(warnings, `Warning console imprevisti:\n${warnings.join('\n')}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function waitForSceneReady(page: Page): Promise<void> {
  await expect(page.locator('[data-scene-host]')).toHaveAttribute('data-scene-state', 'ready', {
    timeout: 30_000,
  });
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  expect(
    metrics.documentWidth,
    `Overflow orizzontale del documento: ${JSON.stringify(metrics)}`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
  expect(
    metrics.bodyWidth,
    `Overflow orizzontale del body: ${JSON.stringify(metrics)}`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

export async function revealAll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const blocks = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    for (const block of blocks) {
      block.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
  });
  // Rivela con calma anche i blocchi sotto la piega e lascia finire le WAAPI (max 700 ms).
  await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(120);
}

export interface AxeViolation {
  readonly id: string;
  readonly impact: string | null;
  readonly help: string;
  readonly nodes: ReadonlyArray<{
    readonly target: ReadonlyArray<string>;
    readonly failureSummary: string;
  }>;
}

/** Inietta axe-core con `page.addScriptTag` e restituisce le violazioni trovate. */
export async function runAxe(page: Page, label: string): Promise<ReadonlyArray<AxeViolation>> {
  await page.addScriptTag({ path: AXE_PATH });
  const violations = await page.evaluate(async () => {
    const scope = window as unknown as {
      axe?: {
        run: (
          context: Document,
          options: Record<string, unknown>,
        ) => Promise<{
          violations: Array<{
            id: string;
            impact: string | null;
            help: string;
            nodes: Array<{ target: unknown[]; failureSummary?: string }>;
          }>;
        }>;
      };
    };
    if (!scope.axe) {
      throw new Error('axe-core non disponibile nella pagina');
    }
    const results = await scope.axe.run(document, {
      runOnly: {
        type: 'tag',
        values: [
          'wcag2a',
          'wcag2aa',
          'wcag21a',
          'wcag21aa',
          'wcag22a',
          'wcag22aa',
          'best-practice',
        ],
      },
      resultTypes: ['violations'],
    });
    return results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.slice(0, 5).map((node) => ({
        target: node.target.map(String),
        failureSummary: node.failureSummary ?? '',
      })),
    }));
  });

  const format = (items: ReadonlyArray<AxeViolation>): string =>
    items
      .map(
        (violation) =>
          `- [${violation.impact ?? 'n/d'}] ${violation.id}: ${violation.help}\n${violation.nodes
            .map(
              (node) =>
                `    ${node.target.join(' ')} → ${node.failureSummary.replace(/\s+/g, ' ')}`,
            )
            .join('\n')}`,
      )
      .join('\n');

  const blocking = violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(blocking, `Violazioni axe serie/critiche (${label}):\n${format(blocking)}`).toEqual([]);

  const minor = violations.filter(
    (violation) => violation.impact !== 'serious' && violation.impact !== 'critical',
  );
  if (minor.length > 0) {
    test.info().annotations.push({
      type: 'axe-minor',
      description: `${label}: ${minor.length} violazioni non gravi\n${format(minor)}`,
    });
  }
  return violations;
}
