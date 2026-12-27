import { expect, revealAll, runAxe, test } from './support';

test.describe('accessibilità automatica (axe-core)', () => {
  test('pagina completa senza violazioni gravi', async ({ page }) => {
    await page.goto('/');
    await revealAll(page);
    await runAxe(page, 'pagina');
  });

  test('dialogo progetto aperto senza violazioni gravi', async ({ page }) => {
    await page.goto('/');

    const trigger = page.locator('[data-project-card="taccuino-di-viaggio"] [data-project-open]');
    await trigger.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await trigger.click();
    const dialog = page.locator('dialog[data-project-dialog="taccuino-di-viaggio"]');
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(450);
    await runAxe(page, 'dialogo progetto');
  });
});
