import { describe, expect, it } from 'vitest';
import {
  ContentValidationError,
  assertContentValid,
  content,
  experiences,
  profile,
  projects,
  stops,
  validateContent,
} from '@/content';
import type { PortfolioContent } from '@/content/types';

describe('modello contenuti', () => {
  it('espone cinque tappe, tre progetti, tre esperienze e competenze raggruppate', () => {
    expect(profile.name).toBe('Andrea Grillo');
    expect(experiences).toHaveLength(3);
    expect(projects).toHaveLength(3);
    expect(stops).toHaveLength(5);
    expect(profile.skills.length).toBeGreaterThanOrEqual(3);

    for (const group of profile.skills) {
      expect(group.items.length).toBeGreaterThan(0);
    }

    expect(stops.map((stop) => stop.kind)).toEqual([
      'hero',
      'about',
      'experience',
      'projects',
      'contact',
    ]);
    expect(stops.map((stop) => stop.scene.landmark)).toEqual([
      'gate',
      'studio',
      'depot',
      'pavilion',
      'lookout',
    ]);
    expect(projects.map((project) => project.slug)).toEqual(['arbiter-desk', 'it-helpdesk', 'rmp']);
    expect(projects.map((project) => project.category)).toEqual(['app', 'web-app', 'web-app']);
    expect(projects.filter((project) => project.featured).map((project) => project.slug)).toEqual([
      'it-helpdesk',
    ]);
  });

  it('supera la validazione senza errori', () => {
    expect(validateContent(content)).toEqual([]);
    expect(() => assertContentValid(content)).not.toThrow();
  });

  it('espone solo link e recapiti reali', () => {
    expect(profile.contacts.email).toBe('andreagrillo23122004@gmail.com');
    expect(profile.socials.github).toBeNull();
    expect(profile.socials.linkedin).toBe('https://www.linkedin.com/in/andrea-grillo-mi/');
    expect(profile.siteUrl).toBe('https://grilloandrea.github.io/my-portfolio/');
    expect(profile.cvUrl).toBe('cv/cv.pdf');

    const links = Object.fromEntries(projects.map((project) => [project.slug, project.links]));
    expect(links['arbiter-desk']).toEqual({
      live: null,
      github: 'https://github.com/grilloandrea/arbiter-desk',
    });
    expect(links['it-helpdesk']).toEqual({
      live: 'https://it-helpdesk-portfolio-2026.onrender.com',
      github: 'https://github.com/grilloandrea/IT-Helpdesk',
    });
    expect(links.rmp).toEqual({
      live: null,
      github: 'https://github.com/grilloandrea/rmp-mini-dam',
    });
  });

  it('usa testi editoriali specifici senza segnaposto generici', () => {
    const editorialCopy = [
      ...profile.bio,
      ...stops.flatMap((stop) => [stop.eyebrow, stop.title, stop.intro]),
      ...projects.flatMap((project) => [project.summary, project.problem, project.solution]),
      ...experiences.flatMap((entry) => [entry.summary, ...(entry.highlights ?? [])]),
    ];

    for (const text of editorialCopy) {
      expect(text.trim().length).toBeGreaterThan(10);
      expect(text).not.toMatch(/lorem ipsum|\bTODO\b|\bTBD\b|example\.com|placeholder/i);
    }
  });

  it('accetta URL, percorsi asset, media e hint di curva validi', () => {
    const validVariant: PortfolioContent = {
      ...content,
      profile: {
        ...profile,
        contacts: { email: 'andrea.grillo@example.org' },
        socials: {
          github: 'https://github.com/grilloandrea',
          linkedin: 'https://www.linkedin.com/in/andrea-grillo-mi/',
        },
        siteUrl: 'https://portfolio.example.org/',
        cvUrl: 'cv/cv.pdf',
      },
      projects: projects.map((project, index) =>
        index === 0
          ? {
              ...project,
              media: [
                {
                  type: 'image' as const,
                  src: 'media/projects/arbiter-desk-04.webp',
                  alt: 'Area di lavoro di un torneo',
                  width: 1920,
                  height: 1038,
                },
                {
                  type: 'video' as const,
                  src: 'media/projects/arbiter-desk-demo.mp4',
                  poster: 'media/projects/arbiter-desk-poster.webp',
                  alt: 'Dimostrazione del torneo',
                  width: 1920,
                  height: 1038,
                  preload: 'none' as const,
                },
              ],
              links: {
                live: 'https://arbiter-desk.example.org/',
                github: 'https://github.com/grilloandrea/arbiter-desk',
              },
            }
          : project,
      ),
      stops: stops.map((stop, index) =>
        index === 1 ? { ...stop, route: { length: 12, turn: -0.5, rise: 2 } } : stop,
      ),
    };

    expect(validateContent(validVariant)).toEqual([]);
  });
});

describe('validazione contenuti', () => {
  it('rifiuta slug di progetto duplicati', () => {
    const invalid: PortfolioContent = {
      ...content,
      projects: [projects[0], { ...projects[1], slug: projects[0].slug }, projects[2]],
    };

    const issues = validateContent(invalid);
    expect(issues).toContainEqual({
      path: 'projects[1].slug',
      message: 'slug duplicato: "arbiter-desk".',
    });
    expect(() => assertContentValid(invalid)).toThrow(ContentValidationError);
  });

  it('rifiuta ID duplicati in esperienze, tappe e gruppi di competenze', () => {
    const invalid: PortfolioContent = {
      ...content,
      profile: {
        ...profile,
        skills: [
          profile.skills[0],
          { ...profile.skills[1], id: profile.skills[0].id },
          ...profile.skills.slice(2),
        ],
      },
      experiences: [experiences[0], { ...experiences[1], id: experiences[0].id }, experiences[2]],
      stops: [stops[0], { ...stops[1], id: stops[0].id }, stops[2], stops[3], stops[4]],
    };

    const duplicatePaths = validateContent(invalid)
      .filter((issue) => issue.message.includes('duplicato'))
      .map((issue) => issue.path);

    expect(duplicatePaths).toEqual(
      expect.arrayContaining(['profile.skills[1].id', 'experiences[1].id', 'stops[1].id']),
    );
  });

  it('rifiuta tappe senza hero iniziale o contact finale', () => {
    const missingHero: PortfolioContent = {
      ...content,
      stops: [stops[1], stops[0], stops[2], stops[3], stops[4]],
    };
    expect(validateContent(missingHero)).toContainEqual({
      path: 'stops[0].kind',
      message: 'la prima tappa deve essere "hero".',
    });

    const missingContact: PortfolioContent = {
      ...content,
      stops: [stops[0], stops[1], stops[2], stops[4], stops[3]],
    };
    const issues = validateContent(missingContact);
    expect(issues).toContainEqual({
      path: 'stops[4].kind',
      message: 'la tappa finale deve essere "contact".',
    });
    expect(issues).toContainEqual({
      path: 'stops[3].kind',
      message: '"contact" può comparire solo come ultima tappa.',
    });
  });

  it('rifiuta URL non validi, email malformate e percorsi CV non sicuri', () => {
    const invalid: PortfolioContent = {
      ...content,
      profile: {
        ...profile,
        contacts: { email: 'andrea.grillo' },
        socials: {
          github: 'javascript:alert(1)',
          linkedin: 'https://www.linkedin.com/in/andrea-grillo-mi/',
        },
        siteUrl: 'ftp://portfolio.example.org',
        cvUrl: '/cv/cv.pdf',
      },
      projects: [
        {
          ...projects[0],
          links: { live: 'https://arbiter-desk.example.org/', github: 'non-un-url' },
        },
        projects[1],
        projects[2],
      ],
    };

    const issues = validateContent(invalid);
    const paths = issues.map((issue) => issue.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'profile.contacts.email',
        'profile.socials.github',
        'profile.siteUrl',
        'profile.cvUrl',
        'projects[0].links.github',
      ]),
    );
    expect(paths).not.toContain('profile.socials.linkedin');
    expect(paths).not.toContain('projects[0].links.live');
    expect(issues).toHaveLength(5);
  });

  it('rifiuta categorie, landmark, accenti, layout e hint numerici non validi', () => {
    const invalid: PortfolioContent = {
      ...content,
      projects: [
        { ...projects[0], category: 'gioco' as never, year: 1999 },
        projects[1],
        projects[2],
      ],
      stops: [
        stops[0],
        {
          ...stops[1],
          layout: 'center' as never,
          scene: {
            ...stops[1].scene,
            landmark: 'lighthouse' as never,
            accent: 'viola' as never,
            seed: -2,
          },
          route: { length: 0, turn: Number.NaN, rise: Number.POSITIVE_INFINITY },
        },
        stops[2],
        stops[3],
        stops[4],
      ],
    };

    const issues = validateContent(invalid);
    const paths = issues.map((issue) => issue.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'projects[0].category',
        'projects[0].year',
        'stops[1].layout',
        'stops[1].scene.landmark',
        'stops[1].scene.accent',
        'stops[1].scene.seed',
        'stops[1].route.length',
        'stops[1].route.turn',
        'stops[1].route.rise',
      ]),
    );
    expect(issues).toHaveLength(9);
  });

  it('rifiuta media con percorsi, dimensioni, alt o preload non validi', () => {
    const invalid: PortfolioContent = {
      ...content,
      projects: [
        {
          ...projects[0],
          media: [
            {
              type: 'image',
              src: '/media/copertina.webp',
              alt: '   ',
              width: 0,
              height: 800,
            },
            {
              type: 'image',
              src: 'media/../segreta.webp',
              alt: 'Mappa del percorso',
              width: 1200,
              height: -1,
            },
            {
              type: 'video',
              src: 'https://cdn.example.org/demo.mp4',
              poster: 'media/projects/demo-poster.webp',
              alt: 'Demo del diario',
              width: 1200,
              height: 800,
              preload: 'auto' as never,
            },
          ],
        },
        { ...projects[1], media: [] },
        projects[2],
      ],
    };

    const issues = validateContent(invalid);
    const paths = issues.map((issue) => issue.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'projects[0].media[0].src',
        'projects[0].media[0].alt',
        'projects[0].media[0].width',
        'projects[0].media[1].src',
        'projects[0].media[1].height',
        'projects[0].media[2].src',
        'projects[0].media[2].preload',
        'projects[1].media',
      ]),
    );
    expect(issues).toHaveLength(8);
  });

  it('rifiuta testi vuoti, bio con paragrafi vuoti e liste senza elementi', () => {
    const invalid: PortfolioContent = {
      ...content,
      profile: {
        ...profile,
        name: '   ',
        availability: '',
        bio: ['Testo valido', '  '],
        skills: [{ id: 'interfacce', title: '', items: [] }],
      },
      experiences: experiences.map((entry, index) =>
        index === 0 ? { ...entry, highlights: [] } : entry,
      ),
      stops: stops.map((stop, index) => (index === 0 ? { ...stop, title: '' } : stop)),
    };

    const issues = validateContent(invalid);
    const paths = issues.map((issue) => issue.path);

    expect(paths).toEqual(
      expect.arrayContaining([
        'profile.name',
        'profile.availability',
        'profile.bio[1]',
        'profile.skills[0].title',
        'profile.skills[0].items',
        'experiences[0].highlights',
        'stops[0].title',
      ]),
    );
  });

  it('raccoglie tutti gli errori in ContentValidationError', () => {
    const invalid: PortfolioContent = {
      ...content,
      projects: [projects[0], { ...projects[1], slug: projects[0].slug, summary: '' }, projects[2]],
    };

    let caught: unknown;
    try {
      assertContentValid(invalid);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ContentValidationError);
    if (caught instanceof ContentValidationError) {
      expect(caught.issues).toHaveLength(2);
      expect(caught.issues[0]?.path).toBe('projects[1].slug');
      expect(caught.issues[1]?.path).toBe('projects[1].summary');
    }
  });
});
