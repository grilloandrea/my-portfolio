import { describe, expect, it } from 'vitest';
import { content, profile, projects, stops } from '@/content';
import type { PortfolioContent } from '@/content/types';
import { resolveAssetUrl } from '@/ui/assets';
import { injectPortfolioHtml, renderHeadTags, renderStatic } from '@/ui/renderStatic';

const TEMPLATE = `<!doctype html>
<html lang="it">
  <head>
    <!--app-head-->
  </head>
  <body>
    <!--app-html-->
  </body>
</html>`;

describe('renderStatic', () => {
  it('prerenderizza skip link, scena, header, cinque tappe e footer', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });
    const sectionIds = [...html.matchAll(/<section class="stop /g)].map((match) => match.index);

    expect(html).toContain('<a class="skip-link" href="#contenuto">Vai al contenuto</a>');
    expect(html).toContain('data-scene-host');
    expect(html).toContain('<canvas class="scene-host__canvas" data-scene-canvas></canvas>');
    expect(html).toContain('data-scene-fallback');
    expect(html).toContain('<header class="site-header"');
    expect(html).toContain('<main class="portfolio" id="contenuto" tabindex="-1">');
    expect(html).toContain('<footer class="site-footer">');
    expect(sectionIds).toHaveLength(5);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('<h1 class="stop__title" id="stop-hero-title">');
    expect(html).toContain('Andrea Rossi');
    expect(html).toContain('Front-end developer e progettista di interfacce');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('<script');
  });

  it('rende navigazione, competenze, timeline, card progetti e contatti dai dati', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });
    const navLinks = [...html.matchAll(/class="site-nav__link" href="#([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(navLinks).toEqual(stops.map((stop) => stop.id));
    expect(html.match(/class="skill-group"/g)).toHaveLength(profile.skills.length);
    expect(html.match(/class="timeline__item"/g)).toHaveLength(content.experiences.length);
    expect(html.match(/<article class="project-card/g)).toHaveLength(projects.length);
    expect(html.match(/aria-labelledby="project-plate-[^"]+-title"/g)).toHaveLength(
      projects.length,
    );
    expect(html).toContain('id="progetto-taccuino-di-viaggio"');
    expect(html).toContain('Web app');
    expect(html).toContain('In evidenza');
    expect(html).toContain('Recapiti in arrivo');
    expect(html).toContain('Atlante di fine estate · © 2026 Andrea Rossi');
  });

  it('non produce controlli o link finti quando i recapiti sono null', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });

    expect(html).not.toContain('channel-link');
    expect(html).not.toContain('class="text-link"');
    expect(html).not.toContain('>null<');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('target="_blank"');
  });

  it('rende link, CV, media e URL con la base corretta', () => {
    const rich: PortfolioContent = {
      ...content,
      profile: {
        ...profile,
        contacts: { email: 'andrea.rossi@studio.it' },
        socials: {
          github: 'https://github.com/grilloandrea',
          linkedin: 'https://www.linkedin.com/in/andrea-rossi',
        },
        cvUrl: 'cv/cv.pdf',
      },
      projects: projects.map((project, index) =>
        index === 0
          ? {
              ...project,
              media: [
                {
                  type: 'image' as const,
                  src: 'media/projects/taccuino-01.webp',
                  alt: 'Mappa del taccuino',
                  width: 1200,
                  height: 800,
                },
              ],
              links: {
                live: 'https://taccuino.example.org/',
                github: 'https://github.com/grilloandrea/taccuino',
              },
            }
          : project,
      ),
    };

    const html = renderStatic(rich, { base: '/my-portfolio/', year: 2026 });

    expect(html).toContain('href="mailto:andrea.rossi@studio.it"');
    expect(html).toContain('src="/my-portfolio/media/projects/taccuino-01.webp"');
    expect(html).toContain('href="/my-portfolio/cv/cv.pdf"');
    expect(html).toContain('download');
    expect(html).toContain('href="https://github.com/grilloandrea"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Apri il progetto');
    expect(html).toContain('Codice su GitHub');
    expect(html).toContain('Scarica il CV in PDF');
    expect(html).not.toContain('Recapiti in arrivo');
    expect(html).not.toContain('>null<');
  });

  it('escapa testi e attributi provenienti dai contenuti', () => {
    const unsafe: PortfolioContent = {
      ...content,
      profile: { ...profile, name: 'A & B <script>alert(1)</script>' },
    };
    const html = renderStatic(unsafe, { base: './', year: 2026 });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('A &amp; B &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(resolveAssetUrl('/', 'cv/cv.pdf')).toBe('/cv/cv.pdf');
    expect(resolveAssetUrl('./', 'cv/cv.pdf')).toBe('./cv/cv.pdf');
    expect(resolveAssetUrl('/my-portfolio/', 'cv/cv.pdf')).toBe('/my-portfolio/cv/cv.pdf');
  });
});

describe('injectPortfolioHtml e head', () => {
  it('inserisce head e corpo nel template al posto dei segnaposto', () => {
    const html = injectPortfolioHtml(TEMPLATE, content, { base: '/', year: 2026 });

    expect(html).not.toContain('<!--app-head-->');
    expect(html).not.toContain('<!--app-html-->');
    expect(html).toContain(
      '<title>Andrea Rossi — Front-end developer e progettista di interfacce</title>',
    );
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('<header class="site-header"');
    expect(renderHeadTags(content)).toContain('Andrea Rossi');
  });

  it('fallisce se il template perde i segnaposto', () => {
    expect(() => injectPortfolioHtml('<html><body></body></html>', content)).toThrow(/segnaposto/);
  });
});
