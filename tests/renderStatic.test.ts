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

function getDialog(html: string, slug: string): string {
  const match = html.match(
    new RegExp(`<dialog[^>]*data-project-dialog="${slug}"[^>]*>[\\s\\S]*?</dialog>`),
  );
  if (!match) {
    throw new Error(`Dialogo ${slug} non trovato`);
  }
  return match[0];
}

describe('renderStatic', () => {
  it('prerenderizza skip link, scena, header, cinque tappe e footer', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });
    const sectionIds = [...html.matchAll(/<section class="stop /g)].map((match) => match.index);

    expect(html).toContain('<a class="skip-link" href="#contenuto">Vai al contenuto</a>');
    expect(html).toContain('data-scene-host');
    expect(html).toContain('<canvas class="scene-host__canvas" data-scene-canvas></canvas>');
    expect(html).toContain('data-scene-fallback');
    expect(html).toContain('data-scene-load hidden');
    expect(html).toContain('Carica la scena 3D');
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
    expect(html).not.toContain('data-copy-email');
    expect(html).not.toContain('data-channel="cv"');
    expect(html).not.toContain('Scarica il CV');
    expect(html).not.toContain('>null<');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('target="_blank"');
    expect(html).not.toMatch(/\bautoplay\b/);
    for (const project of projects) {
      const dialog = getDialog(html, project.slug);
      expect(dialog).toContain('Demo e codice non pubblici al momento.');
      expect(dialog).not.toContain('class="button button--');
      expect(dialog).not.toContain('class="text-link"');
    }
  });

  it('deriva i filtri categoria dai progetti e collega card e dialoghi', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });
    const filterValues = [...html.matchAll(/data-project-filter="([^"]+)"/g)].map(
      (match) => match[1],
    );
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);

    expect(filterValues).toEqual(['all', 'web-app', 'app', 'tool', 'experiment']);
    expect(html.match(/class="filter-chip"/g)).toHaveLength(5);
    expect(html).toContain(
      'data-project-filters role="group" aria-label="Filtra i progetti per categoria" hidden',
    );
    expect(html.match(/<dialog class="project-dialog"/g)).toHaveLength(projects.length);
    expect(new Set(ids).size).toBe(ids.length);

    for (const project of projects) {
      const dialog = getDialog(html, project.slug);
      expect(html).toContain(`data-project-card="${project.slug}"`);
      expect(html).toContain(
        `href="?progetto=${project.slug}" data-project-open="${project.slug}"`,
      );
      expect(html).toContain(`id="progetto-dialog-${project.slug}"`);
      expect(html).toContain(`data-project-dialog="${project.slug}"`);
      expect(dialog).toContain(`aria-labelledby="project-dialog-${project.slug}-title"`);
      expect(dialog).toContain('autofocus');
      expect(dialog).toContain('data-project-close');
      expect(dialog).toContain('data-lenis-prevent');
      expect(dialog).toContain('Il problema');
      expect(dialog).toContain('La soluzione');
      expect(dialog).toContain(project.problem);
      expect(dialog).toContain(project.solution);
      expect(dialog).toContain('Stack');
      expect(dialog).toContain(project.summary);
    }

    const mixed: PortfolioContent = {
      ...content,
      projects: projects.map((project, index) =>
        index < 2 ? project : { ...project, category: 'tool' as const },
      ),
    };
    const mixedHtml = renderStatic(mixed, { base: '/', year: 2026 });
    expect(
      [...mixedHtml.matchAll(/data-project-filter="([^"]+)"/g)].map((match) => match[1]),
    ).toEqual(['all', 'web-app', 'tool']);

    const single: PortfolioContent = {
      ...content,
      projects: projects.map((project) => ({ ...project, category: 'web-app' as const })),
    };
    const singleHtml = renderStatic(single, { base: '/', year: 2026 });
    expect(singleHtml).not.toContain('data-project-filters');
  });

  it('rende media locali lazy, video senza autoplay e link reali nei dialoghi', () => {
    const rich: PortfolioContent = {
      ...content,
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
                {
                  type: 'video' as const,
                  src: 'media/projects/taccuino-demo.mp4',
                  poster: 'media/projects/taccuino-poster.webp',
                  alt: 'Dimostrazione del taccuino',
                  width: 1200,
                  height: 800,
                  preload: 'none' as const,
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
    const dialog = getDialog(html, 'taccuino-di-viaggio');

    // Card: la prima voce immagine resta un <img> nativo lazy con src reale.
    expect(html).toContain('src="/my-portfolio/media/projects/taccuino-01.webp"');
    expect(dialog).toContain('data-lazy-src="/my-portfolio/media/projects/taccuino-01.webp"');
    expect(dialog).toContain('loading="lazy"');
    expect(dialog).toContain('decoding="async"');
    expect(dialog).toContain('alt="Mappa del taccuino"');
    expect(dialog).toContain('data-lazy-src="/my-portfolio/media/projects/taccuino-demo.mp4"');
    expect(dialog).toContain(
      'data-lazy-poster="/my-portfolio/media/projects/taccuino-poster.webp"',
    );
    expect(dialog).not.toMatch(/<img[^>]*\ssrc=/);
    expect(dialog).not.toMatch(/<video[^>]*\s(src|poster)=/);
    expect(dialog).toContain('preload="none"');
    expect(dialog).toContain('controls');
    expect(dialog).toContain('data-lazy-video');
    expect(dialog).not.toMatch(/\bautoplay\b/);
    expect(dialog).not.toContain('<iframe');

    expect(dialog).toContain('class="button button--primary"');
    expect(dialog).toContain('href="https://taccuino.example.org/"');
    expect(dialog).toContain('class="button button--secondary"');
    expect(dialog).toContain('href="https://github.com/grilloandrea/taccuino"');
    expect(dialog).toContain('target="_blank"');
    expect(dialog).toContain('rel="noopener noreferrer"');
    expect(dialog).not.toContain('Demo e codice non pubblici');

    expect(html.match(/data-lazy-video/g)).toHaveLength(1);
    const placeholderDialog = getDialog(html, 'scaletta');
    expect(placeholderDialog).toContain('project-dialog-plate-scaletta-title');
    expect(placeholderDialog).not.toContain('class="button button--');

    const videoPreview: PortfolioContent = {
      ...content,
      projects: projects.map((project, index) =>
        index === 0
          ? {
              ...project,
              media: [
                {
                  type: 'video' as const,
                  src: 'media/projects/taccuino-demo.mp4',
                  poster: 'media/projects/taccuino-poster.webp',
                  alt: 'Dimostrazione del taccuino',
                  width: 1200,
                  height: 800,
                  preload: 'none' as const,
                },
              ],
            }
          : project,
      ),
    };
    const videoHtml = renderStatic(videoPreview, { base: '/', year: 2026 });
    const cardRegion =
      videoHtml.match(
        /<article[^>]*data-project-card="taccuino-di-viaggio"[^>]*>[\s\S]*?<\/article>/,
      )?.[0] ?? '';
    expect(cardRegion).toContain('<video class="project-card__media"');
    expect(cardRegion).toContain('src="/media/projects/taccuino-demo.mp4"');
    expect(cardRegion).toContain('data-lazy-poster="/media/projects/taccuino-poster.webp"');
    expect(cardRegion).not.toMatch(/<video[^>]*\sposter=/);
    expect(cardRegion).toContain('preload="none"');
    expect(cardRegion).toContain('controls');
    expect(cardRegion).toContain('data-lazy-video');
    expect(cardRegion).not.toMatch(/\bautoplay\b/);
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
    expect(html).toContain('data-channel="email"');
    expect(html).toContain('data-copy-email="andrea.rossi@studio.it"');
    expect(html).toContain('aria-label="Copia indirizzo email"');
    expect(html).toContain('data-copy-feedback role="status" aria-live="polite" hidden');
    expect(html).toContain('src="/my-portfolio/media/projects/taccuino-01.webp"');
    expect(html).toContain('href="/my-portfolio/cv/cv.pdf"');
    expect(html).toContain('data-channel="cv"');
    expect(html).toContain('download');
    expect(html).toContain('href="https://github.com/grilloandrea"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Apri il progetto');
    expect(html).toContain('Codice su GitHub');
    expect(html).toContain('Scarica il CV in PDF');
    expect(html).not.toContain('Recapiti in arrivo');
    expect(html).not.toContain('>null<');
  });

  it('espone ganci di reveal, stato vuoto filtri, contatore live e sottolineature', () => {
    const html = renderStatic(content, { base: '/', year: 2026 });

    // Reveal una tantum: blocchi editoriali marcati, ma nessuno stato nascosto senza JS.
    expect(html.match(/\sdata-reveal(?=[\s>])/g)?.length).toBe(18);
    expect(html).not.toContain('data-reveal-state');
    expect(html).not.toContain('data-motion');

    // Filtri: pulsanti collegati alla griglia, contatore annunciato per intero, stato vuoto nascosto.
    expect(html).toContain('id="progetti-elenco" data-project-grid');
    expect(html.match(/aria-controls="progetti-elenco"/g)).toHaveLength(5);
    expect(html).toContain('data-project-count aria-live="polite" aria-atomic="true"');
    expect(html).toContain('data-project-empty hidden>Nessun progetto in questa categoria.');

    // Sottolineature animate: solo sul link reale del footer (placeholder senza link progetto).
    expect(html.match(/class="link-underline"/g)).toHaveLength(1);
    expect(html).toContain('<span class="link-underline">Torna all’inizio</span>');

    const rich: PortfolioContent = {
      ...content,
      projects: projects.map((project, index) =>
        index === 0
          ? {
              ...project,
              links: {
                live: 'https://taccuino.example.org/',
                github: 'https://github.com/grilloandrea/taccuino',
              },
            }
          : project,
      ),
    };
    const richHtml = renderStatic(rich, { base: '/', year: 2026 });
    expect(richHtml).toContain('<span class="link-underline">Apri il progetto</span>');
    expect(richHtml).toContain('<span class="link-underline">Codice su GitHub</span>');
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
