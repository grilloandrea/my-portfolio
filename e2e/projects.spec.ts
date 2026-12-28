import {
  CATEGORY_FILTERS,
  PROJECT_SLUGS,
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForSceneReady,
} from './support';

test.describe('progetti: filtri, dialoghi e deep link', () => {
  test('filtri categoria: stato premuto, card visibili, conteggio e tastiera', async ({ page }) => {
    await page.goto('/');

    const group = page.locator('[data-project-filters]');
    const count = page.locator('[data-project-count]');
    const grid = page.locator('[data-project-grid]');
    await expect(group).toBeVisible();
    await expect(count).toHaveText('3 progetti personali · 1 in evidenza');

    for (const filter of CATEGORY_FILTERS) {
      const button = group.locator(`[data-project-filter="${filter.value}"]`);
      await button.click();

      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(group.locator('[data-project-filter="all"]')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      for (const other of CATEGORY_FILTERS) {
        if (other.value === filter.value) {
          continue;
        }
        await expect(group.locator(`[data-project-filter="${other.value}"]`)).toHaveAttribute(
          'aria-pressed',
          'false',
        );
      }
      for (const slug of filter.hidden) {
        await expect(page.locator(`[data-project-card="${slug}"]`)).toBeHidden();
      }
      for (const slug of filter.visible) {
        await expect(page.locator(`[data-project-card="${slug}"]`)).toBeVisible();
      }
      await expect(grid).toHaveAttribute('data-filter', filter.value);
      await expect(grid).toHaveAttribute('data-empty', 'false');
      await expect(page.locator('[data-project-empty]')).toBeHidden();
      await expect(count).toHaveText(filter.count);
    }

    await group.locator('[data-project-filter="all"]').click();
    await expect(group.locator('[data-project-filter="all"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const slug of PROJECT_SLUGS) {
      await expect(page.locator(`[data-project-card="${slug}"]`)).toBeVisible();
    }
    await expect(grid).toHaveAttribute('data-filter', 'all');
    await expect(count).toHaveText('3 progetti personali · 1 in evidenza');

    const keyboardButton = group.locator('[data-project-filter="app"]');
    await keyboardButton.focus();
    await page.keyboard.press('Space');
    await expect(keyboardButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-project-card="arbiter-desk"]')).toBeVisible();
    await expect(page.locator('[data-project-card="it-helpdesk"]')).toBeHidden();
    await expect(count).toHaveText('1 di 3 progetti · App');
  });

  test('dialogo progetto: apertura, focus, scroll lock, dimensioni, chiusura e ripristino', async ({
    page,
  }) => {
    await page.goto('/');
    await waitForSceneReady(page);

    const slug = 'arbiter-desk';
    const trigger = page.locator(`[data-project-card="${slug}"] [data-project-open]`);
    const dialog = page.locator(`dialog[data-project-dialog="${slug}"]`);
    const closeButton = dialog.locator('[data-project-close]');

    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();

    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('open', '');
    await expect(page).toHaveURL(new RegExp(`\\?progetto=${slug}$`));
    await expect(page.locator('html')).toHaveClass(/is-scroll-locked/);
    await expect(closeButton).toBeFocused();
    await expect(dialog.locator('.project-dialog__title')).toHaveText('Arbiter Desk');
    await expect(dialog.locator('.project-dialog__links-note')).toHaveCount(0);
    await expect(dialog.locator('a[href]')).toHaveCount(1);
    await expect(dialog.locator('a[href]')).toHaveAttribute(
      'href',
      'https://github.com/grilloandrea/arbiter-desk',
    );
    await expect(dialog.locator('figure img').first()).toBeVisible();

    const box = await dialog.boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height + 1);
    await expectNoHorizontalOverflow(page);

    const scrollWhileOpen = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('html')).not.toHaveClass(/is-scroll-locked/);
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(trigger).toBeFocused();
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollWhileOpen)).toBeLessThan(4);

    await trigger.click();
    await expect(dialog).toBeVisible();
    await closeButton.click();
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    // Click sull'angolo in alto a sinistra: fuori dalla scheda (backdrop del <dialog>).
    await page.mouse.click(4, 4);
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(trigger).toBeFocused();
    await expectNoHorizontalOverflow(page);
  });

  test('deep link valido, parametro sconosciuto e pulizia URL', async ({ page }) => {
    await page.goto('/?progetto=it-helpdesk');
    const dialog = page.locator('dialog[data-project-dialog="it-helpdesk"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.project-dialog__title')).toHaveText('IT Helpdesk');
    await expect(page).toHaveURL(/\?progetto=it-helpdesk$/);
    await expect(dialog.locator('[data-project-close]')).toBeFocused();
    await expect(page.locator('html')).toHaveClass(/is-scroll-locked/);
    await expect(dialog.locator('a[href]')).toHaveCount(2);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(page.locator('html')).not.toHaveClass(/is-scroll-locked/);
    await expect(page.locator('#contenuto')).toBeFocused();

    await page.reload();
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/progetto=/);

    await page.goto('/?progetto=inesistente');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(page.locator('[data-project-card]')).toHaveCount(3);
  });

  test('cronologia: indietro chiude il dialogo, avanti lo riapre', async ({ page }) => {
    await page.goto('/');
    await waitForSceneReady(page);

    const slug = 'rmp';
    const trigger = page.locator(`[data-project-card="${slug}"] [data-project-open]`);
    const dialog = page.locator(`dialog[data-project-dialog="${slug}"]`);
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`\\?progetto=${slug}$`));

    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/progetto=/);
    await expect(page.locator('html')).not.toHaveClass(/is-scroll-locked/);
    await expect(trigger).toBeFocused();

    await page.goForward();
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`\\?progetto=${slug}$`));
    await expect(page.locator('html')).toHaveClass(/is-scroll-locked/);
    await expect(dialog.locator('[data-project-close]')).toBeFocused();
  });
});
