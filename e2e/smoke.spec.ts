import { STOPS, expect, expectNoHorizontalOverflow, test, waitForSceneReady } from './support';

test.describe('caricamento, struttura e scena', () => {
  test('prerender e idratazione: titolo, tappe, progetti, filtri e stato attivo', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await expect(page).toHaveTitle(
      'Andrea Rossi — Front-end developer e progettista di interfacce',
    );
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(
      'Interfacce chiare, anche quando il problema non lo è.',
    );

    for (const id of STOPS) {
      await expect(page.locator(`#${id}[data-stop="${id}"]`)).toHaveCount(1);
    }
    await expect(page.locator('[data-project-card]')).toHaveCount(4);
    await expect(page.locator('dialog[data-project-dialog]')).toHaveCount(4);
    await expect(page.locator('[data-project-filters]')).toBeVisible();
    await expect(page.locator('[data-scene-load]')).toBeHidden();
    await expect(page.locator('.site-nav__link')).toHaveCount(5);
    await expect(page.locator('.site-nav__link[aria-current="location"]')).toHaveCount(1);
    await expect(page.locator('.site-nav__link[href="#hero"]')).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  test('scena 3D: contesto WebGL2, tier, canvas e primo frame', async ({ page }) => {
    await page.goto('/');
    await waitForSceneReady(page);

    const host = page.locator('[data-scene-host]');
    await expect(host).toHaveAttribute('data-scene-tier', /^(high|medium|low)$/);
    await expect(host).toHaveAttribute('data-scene-dpr', /^\d+(\.\d+)?$/);
    const progress = Number(await host.getAttribute('data-scene-progress'));
    expect(Number.isFinite(progress)).toBe(true);
    expect(progress).toBeLessThan(0.05);
    const calls = Number(await host.getAttribute('data-scene-calls'));
    expect(calls).toBeGreaterThan(0);

    const canvas = page.locator('[data-scene-canvas]');
    const size = await canvas.evaluate((element: HTMLCanvasElement) => ({
      width: element.width,
      height: element.height,
    }));
    expect(size.width).toBeGreaterThan(0);
    expect(size.height).toBeGreaterThan(0);
    await expect
      .poll(async () =>
        Number(await canvas.evaluate((element) => getComputedStyle(element).opacity)),
      )
      .toBeGreaterThan(0.9);
  });

  test('nessun overflow orizzontale lungo tutte le tappe', async ({ page }) => {
    await page.goto('/');
    await expectNoHorizontalOverflow(page);

    for (const id of STOPS) {
      await page
        .locator(`#${id}`)
        .evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(80);
      await expectNoHorizontalOverflow(page);
    }

    await page
      .locator('#hero')
      .evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await expectNoHorizontalOverflow(page);
  });
});
