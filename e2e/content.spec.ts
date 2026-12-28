import { expect, test } from './support';

test.describe('contenuti reali, CV, metadati e licenze', () => {
  test('CV scaricabile: link, risposta PDF valida e nome file', async ({ page }) => {
    await page.goto('/');

    const link = page.locator('[data-channel="cv"]');
    await expect(link).toHaveAttribute('href', '/cv/cv.pdf');
    await expect(link).toHaveAttribute('download', '');
    await expect(link).toContainText('Scarica il CV in PDF');

    const response = await page.request.get('/cv/cv.pdf');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    const body = await response.body();
    expect(body.length).toBeGreaterThan(10_000);
    expect(body.subarray(0, 5).toString()).toBe('%PDF-');

    const downloadPromise = page.waitForEvent('download');
    await link.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('cv.pdf');
  });

  test('metadati SEO, JSON-LD Person e social card 1200×630', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle('Andrea Grillo — Junior Software Developer');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /Andrea Grillo — Junior Software Developer/,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Andrea Grillo — Junior Software Developer',
    );
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'it_IT');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://grilloandrea.github.io/my-portfolio/',
    );
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      'https://grilloandrea.github.io/my-portfolio/',
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://grilloandrea.github.io/my-portfolio/og.png',
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      'content',
      'summary_large_image',
    );
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      'https://grilloandrea.github.io/my-portfolio/og.png',
    );

    const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
    expect(jsonLd).not.toBeNull();
    const person = JSON.parse(jsonLd ?? '{}') as Record<string, unknown>;
    expect(person['@type']).toBe('Person');
    expect(person.name).toBe('Andrea Grillo');
    expect(person.jobTitle).toBe('Junior Software Developer');
    expect(person.email).toBe('andreagrillo23122004@gmail.com');
    expect(person.sameAs).toEqual(['https://www.linkedin.com/in/andrea-grillo-mi/']);
    expect(person.url).toBe('https://grilloandrea.github.io/my-portfolio/');
    expect(person.image).toBe('https://grilloandrea.github.io/my-portfolio/og.png');

    const ogResponse = await page.request.get('/og.png');
    expect(ogResponse.status()).toBe(200);
    expect(ogResponse.headers()['content-type']).toContain('image/png');
    const dimensions = await page.evaluate(async () => {
      const image = new Image();
      image.src = '/og.png';
      await image.decode();
      return { width: image.naturalWidth, height: image.naturalHeight };
    });
    expect(dimensions).toEqual({ width: 1200, height: 630 });

    const sitemapResponse = await page.request.get('/sitemap.xml');
    expect(sitemapResponse.status()).toBe(200);
    expect(sitemapResponse.headers()['content-type']).toContain('xml');
    expect(await sitemapResponse.text()).toContain(
      '<loc>https://grilloandrea.github.io/my-portfolio/</loc>',
    );

    const robotsResponse = await page.request.get('/robots.txt');
    expect(robotsResponse.status()).toBe(200);
    expect(await robotsResponse.text()).toContain(
      'Sitemap: https://grilloandrea.github.io/my-portfolio/sitemap.xml',
    );
  });

  test('licenze distribuite in dist/licenses e contenuti senza placeholder', async ({ page }) => {
    await page.goto('/');

    const notices = await page.request.get('/licenses/THIRD_PARTY_NOTICES.md');
    expect(notices.status()).toBe(200);
    expect(await notices.text()).toContain('Third-party notices');

    for (const file of ['three.txt', 'lenis.txt', 'fontsource-variable-fraunces.txt']) {
      const response = await page.request.get(`/licenses/${file}`);
      expect(response.status(), `Licenza mancante: ${file}`).toBe(200);
      expect((await response.text()).length).toBeGreaterThan(100);
    }

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('Andrea Grillo');
    expect(bodyText).toContain('Arbiter Desk');
    expect(bodyText).toContain('IT Helpdesk');
    expect(bodyText).toContain('R.M.P');
    expect(bodyText).not.toContain('Andrea Rossi');
    expect(bodyText).not.toContain('Taccuino di viaggio');
    expect(bodyText).not.toContain('example.com');
  });
});
