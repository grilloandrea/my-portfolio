import { expect, test, waitForSceneReady } from './support';

test.describe('navigazione e ancore', () => {
  test('menu tra tappe: scroll, focus, hash e stato attivo', async ({ page }) => {
    await page.goto('/');
    await waitForSceneReady(page);

    const nav = page.locator('.site-nav');
    const projectsLink = nav.locator('[href="#projects"]');
    const contactLink = nav.locator('[href="#contact"]');

    await expect(nav.locator('[href="#hero"]')).toHaveAttribute('aria-current', 'location');

    await projectsLink.click();
    await expect(projectsLink).toHaveAttribute('aria-current', 'location');
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('#projects')).toBeFocused();
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);

    await contactLink.click();
    await expect(contactLink).toHaveAttribute('aria-current', 'location');
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('#contact')).toBeFocused();

    await page.locator('a.brand').click();
    await expect(page).toHaveURL(/#hero$/);
    await expect(nav.locator('[href="#hero"]')).toHaveAttribute('aria-current', 'location');
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect(page.locator('#hero')).toBeFocused();
  });

  test('skip link da tastiera e CTA hero', async ({ page }) => {
    await page.goto('/');
    await waitForSceneReady(page);

    await page.keyboard.press('Tab');
    const skipLink = page.locator('.skip-link');
    await expect(skipLink).toBeFocused();
    const skipBox = await skipLink.boundingBox();
    expect(skipBox).not.toBeNull();
    expect(skipBox!.height).toBeGreaterThanOrEqual(44);

    await page.keyboard.press('Enter');
    await expect(page.locator('#contenuto')).toBeFocused();
    await expect(page).toHaveURL(/#contenuto$/);

    await page.locator('a.button--primary[href="#projects"]').click();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('.site-nav__link[href="#projects"]')).toHaveAttribute(
      'aria-current',
      'location',
    );
    await expect(page.locator('#projects')).toBeFocused();
  });
});
