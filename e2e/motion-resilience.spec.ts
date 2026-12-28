import { expect, expectNoHorizontalOverflow, test, waitForSceneReady } from './support';

test.describe('reduced motion', () => {
  test('preferenza ridotta al caricamento: reveal subito visibile e ancore istantanee', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await expect(page.locator('[data-reveal]')).toHaveCount(17);
    await expect(page.locator('[data-reveal][data-reveal-state="shown"]')).toHaveCount(17);
    await expect(page.locator('[data-reveal][data-reveal-state="pending"]')).toHaveCount(0);
    await expect(page.locator('[data-reveal]').first()).toHaveCSS('opacity', '1');
    const transform = await page
      .locator('[data-reveal]')
      .first()
      .evaluate((element) => getComputedStyle(element).transform);
    expect(transform).toBe('none');

    await waitForSceneReady(page);
    const host = page.locator('[data-scene-host]');
    expect(Number(await host.getAttribute('data-scene-progress'))).toBeLessThan(0.05);

    const contactLink = page.locator('.site-nav__link[href="#contact"]');
    await contactLink.click();
    await expect(contactLink).toHaveAttribute('aria-current', 'location', { timeout: 1500 });
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('#contact')).toBeFocused();
    await expect
      .poll(async () => page.evaluate(() => window.scrollY), { timeout: 1500 })
      .toBeGreaterThan(500);
    await expect
      .poll(async () => Number(await host.getAttribute('data-scene-progress')), { timeout: 1500 })
      .toBeGreaterThan(0.95);
    await expect(page.locator('[data-reveal][data-reveal-state="pending"]')).toHaveCount(0);
  });

  test('toggle live reduced motion senza reload e senza perdere lo stato dei filtri', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
    expect(
      await page.locator('[data-reveal][data-reveal-state="pending"]').count(),
    ).toBeGreaterThan(0);

    const appFilter = page.locator('[data-project-filter="app"]');
    await appFilter.click();
    await expect(appFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-project-card="arbiter-desk"]')).toBeVisible();
    await expect(page.locator('[data-project-card="it-helpdesk"]')).toBeHidden();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await expect(page.locator('[data-reveal][data-reveal-state="pending"]')).toHaveCount(0);
    await expect(page.locator('[data-reveal][data-reveal-state="shown"]')).toHaveCount(17);
    await expect(appFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-project-card="arbiter-desk"]')).toBeVisible();
    await expect(page.locator('[data-project-card="it-helpdesk"]')).toBeHidden();

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
    await expect(appFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-project-card="arbiter-desk"]')).toBeVisible();
    await expect(page.locator('[data-project-card="it-helpdesk"]')).toBeHidden();
  });
});

test.describe('resilienza e risparmio dati', () => {
  test('assenza WebGL: fallback statico con UI, filtri e dialoghi funzionanti', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext');
      const original = descriptor?.value as ((...parameters: unknown[]) => unknown) | undefined;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (/^(webgl2?|experimental-webgl)$/.test(type)) {
          return null;
        }
        return original ? original.apply(this, [type, ...args]) : null;
      } as unknown as typeof HTMLCanvasElement.prototype.getContext;
    });

    await page.goto('/');
    const host = page.locator('[data-scene-host]');
    await expect(host).toHaveAttribute('data-scene-state', 'fallback', { timeout: 20_000 });

    const fallback = page.locator('[data-scene-fallback]');
    const canvas = page.locator('[data-scene-canvas]');
    await expect(fallback).toBeVisible();
    await expect
      .poll(async () =>
        Number(await fallback.evaluate((element) => getComputedStyle(element).opacity)),
      )
      .toBeGreaterThan(0.9);
    await expect
      .poll(async () =>
        Number(await canvas.evaluate((element) => getComputedStyle(element).opacity)),
      )
      .toBeLessThan(0.1);

    await page.locator('[data-project-filter="app"]').click();
    await expect(page.locator('[data-project-card="arbiter-desk"]')).toBeVisible();
    await expect(page.locator('[data-project-card="it-helpdesk"]')).toBeHidden();

    const trigger = page.locator('[data-project-card="arbiter-desk"] [data-project-open]');
    await trigger.click();
    const dialog = page.locator('dialog[data-project-dialog="arbiter-desk"]');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    const contactLink = page.locator('.site-nav__link[href="#contact"]');
    await contactLink.click();
    await expect(contactLink).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('#contact')).toBeFocused();
    await expect(page.locator('h1')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('Save-Data: Tavola 01 statica, nessun chunk scena, caricamento esplicito da tastiera', async ({
    page,
  }) => {
    const sceneRequests: string[] = [];
    page.on('request', (request) => {
      if (/createJourney|three-/.test(request.url())) {
        sceneRequests.push(request.url());
      }
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', {
        configurable: true,
        value: { saveData: true },
      });
    });

    await page.goto('/');
    const host = page.locator('[data-scene-host]');
    await expect(host).toHaveAttribute('data-scene-state', 'static');
    const button = page.locator('[data-scene-load]');
    await expect(button).toBeVisible();
    await expect(button).toContainText('Carica la scena 3D');
    await page.waitForTimeout(600);
    expect(sceneRequests).toEqual([]);
    const fallback = page.locator('[data-scene-fallback]');
    await expect(fallback).toBeVisible();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);

    await button.focus();
    await page.keyboard.press('Enter');
    await expect(host).toHaveAttribute('data-scene-state', 'ready', { timeout: 30_000 });
    await expect(button).toBeHidden();
    expect(sceneRequests.length).toBeGreaterThan(0);
  });
});
