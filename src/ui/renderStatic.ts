import { PROJECT_CATEGORIES, PROJECT_CATEGORY_LABELS } from '../content/types.ts';
import type {
  Experience,
  JourneyStop,
  Media,
  PortfolioContent,
  Profile,
  Project,
  ProjectCategory,
  SkillGroup,
} from '../content/types.ts';
import { icons, renderProjectPlate, renderSceneIllustration, resolveAssetUrl } from './assets.ts';
import { escapeHtml, renderAttributes } from './html.ts';

export interface RenderStaticOptions {
  /** Base pubblica di Vite, ad esempio `/` oppure `/my-portfolio/`. */
  readonly base?: string;
  /** Anno del colophon; nei test viene passato esplicitamente. */
  readonly year?: number;
}

interface ContactChannel {
  readonly id: 'email' | 'github' | 'linkedin' | 'cv';
  readonly label: string;
  readonly value: string;
  readonly href: string;
  readonly icon: string;
  readonly external: boolean;
  readonly download: boolean;
}

const HEAD_PLACEHOLDER = '<!--app-head-->';
const BODY_PLACEHOLDER = '<!--app-html-->';

function formatIndex(index: number): string {
  return String(index).padStart(2, '0');
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
}

function formatLinkLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${host}${path}`;
  } catch {
    return url;
  }
}

function normalizeSiteUrl(siteUrl: string | null): string | null {
  if (!siteUrl) {
    return null;
  }
  try {
    const url = new URL(siteUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    url.hash = '';
    url.search = '';
    if (!url.pathname.endsWith('/')) {
      url.pathname += '/';
    }
    return url.toString();
  } catch {
    return null;
  }
}

function buildDescription(profile: Profile): string {
  return `${profile.name} — ${profile.role}. Portfolio personale con progetti, esperienze, competenze, CV scaricabile e contatti.`;
}

function buildPersonJsonLd(
  content: PortfolioContent,
  canonical: string | null,
  ogImage: string | null,
): string {
  const { profile } = content;
  const sameAs = [profile.socials.github, profile.socials.linkedin].filter(
    (url): url is string => url !== null,
  );
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    jobTitle: profile.role,
    description: buildDescription(profile),
    address: {
      '@type': 'PostalAddress',
      addressLocality: profile.location,
      addressCountry: 'IT',
    },
  };

  if (profile.contacts.email) {
    data.email = profile.contacts.email;
  }
  if (sameAs.length > 0) {
    data.sameAs = sameAs;
  }
  if (canonical) {
    data.url = canonical;
  }
  if (ogImage) {
    data.image = ogImage;
  }

  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

/** Titolo, descrizione, Open Graph, JSON-LD Person e canonical condizionato a siteUrl. */
export function renderHeadTags(content: PortfolioContent): string {
  const { profile } = content;
  const title = `${profile.name} — ${profile.role}`;
  const description = buildDescription(profile);
  const canonical = normalizeSiteUrl(profile.siteUrl);
  const ogImage = canonical ? new URL('og.png', canonical).toString() : null;
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    '<meta name="robots" content="index, follow" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="it_IT" />',
    `<meta property="og:site_name" content="${escapeHtml(profile.name)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
  ];

  if (canonical && ogImage) {
    tags.push(
      `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
      `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
      `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
      '<meta property="og:image:type" content="image/png" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      `<meta property="og:image:alt" content="${escapeHtml(title)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
      `<meta name="twitter:image:alt" content="${escapeHtml(title)}" />`,
    );
  }

  tags.push(
    `<script type="application/ld+json">${buildPersonJsonLd(content, canonical, ogImage)}</script>`,
  );

  return tags.join('\n    ');
}

/** Sitemap con la sola home: emessa in build quando `siteUrl` è valorizzato. */
export function renderSitemap(content: PortfolioContent): string | null {
  const canonical = normalizeSiteUrl(content.profile.siteUrl);
  if (!canonical) {
    return null;
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${escapeHtml(canonical)}</loc>`,
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
}

/** Inserisce head e corpo prerenderizzati nel template `index.html`. */
export function injectPortfolioHtml(
  template: string,
  content: PortfolioContent,
  options: RenderStaticOptions = {},
): string {
  if (!template.includes(HEAD_PLACEHOLDER) || !template.includes(BODY_PLACEHOLDER)) {
    throw new Error(
      `index.html non valido: servono i segnaposto ${HEAD_PLACEHOLDER} e ${BODY_PLACEHOLDER}.`,
    );
  }

  return template
    .replace(HEAD_PLACEHOLDER, () => renderHeadTags(content))
    .replace(BODY_PLACEHOLDER, () => renderStatic(content, options));
}

/** Corpo completo della pagina: skip link, scena, header, main e footer. */
export function renderStatic(content: PortfolioContent, options: RenderStaticOptions = {}): string {
  const base = options.base ?? '/';
  const year = options.year ?? new Date().getFullYear();
  const { profile, stops } = content;
  const sections = stops.map((stop) => renderStop(stop, content, base)).join('\n');

  return [
    '<a class="skip-link" href="#contenuto">Vai al contenuto</a>',
    renderSceneHost(),
    renderHeader(profile, stops),
    `<main class="portfolio" id="contenuto" tabindex="-1">\n${sections}\n</main>`,
    renderFooter(profile, year),
    renderProjectDialogs(content.projects, base),
  ].join('\n');
}

function renderSceneHost(): string {
  return `<div class="scene-host" data-scene-host aria-hidden="true">
  <div class="scene-host__art" data-scene-fallback>${renderSceneIllustration()}</div>
  <canvas class="scene-host__canvas" data-scene-canvas></canvas>
  <p class="scene-host__caption"><span>Tavola 01</span><span>Atlante di fine estate</span></p>
</div>`;
}

function renderHeader(profile: Profile, stops: readonly JourneyStop[]): string {
  const navItems = stops
    .map(
      (stop, index) => `<li>
          <a class="site-nav__link" href="#${escapeHtml(stop.id)}">
            <span class="site-nav__num" aria-hidden="true">${formatIndex(index)}</span>
            <span>${escapeHtml(stop.navLabel)}</span>
          </a>
        </li>`,
    )
    .join('\n        ');

  const brandLabel = `${profile.name} — Atlante personale, torna all’inizio`;

  return `<header class="site-header" data-site-header>
  <div class="site-header__inner">
    <a class="brand" href="#hero" aria-label="${escapeHtml(brandLabel)}">
      <span class="brand__mark" aria-hidden="true">${icons.compass}</span>
      <span class="brand__text">
        <span class="brand__name">${escapeHtml(profile.name)}</span>
        <span class="brand__tag">Atlante personale</span>
      </span>
    </a>
    <nav class="site-nav" aria-label="Tappe dell’atlante">
      <ol class="site-nav__list" role="list">
        ${navItems}
      </ol>
    </nav>
  </div>
</header>`;
}

function renderStop(stop: JourneyStop, content: PortfolioContent, base: string): string {
  const headingTag = stop.kind === 'hero' ? 'h1' : 'h2';
  const titleId = `stop-${stop.id}-title`;
  const attributes = renderAttributes({
    class: `stop stop--${stop.kind}`,
    id: stop.id,
    'data-stop': stop.id,
    'data-kind': stop.kind,
    'data-layout': stop.layout,
    'data-landmark': stop.scene.landmark,
    'data-accent': stop.scene.accent,
    'aria-labelledby': titleId,
  });

  return `<section${attributes}>
  <div class="stop__panel">
    <header class="stop__header" data-reveal>
      <p class="eyebrow"><span class="eyebrow__mark" aria-hidden="true"></span>${escapeHtml(stop.eyebrow)}</p>
      <${headingTag} class="stop__title" id="${titleId}">${escapeHtml(stop.title)}</${headingTag}>
      <p class="stop__intro">${escapeHtml(stop.intro)}</p>
    </header>
    <div class="stop__body">
      ${renderStopBody(stop, content, base)}
    </div>
  </div>
</section>`;
}

function renderStopBody(stop: JourneyStop, content: PortfolioContent, base: string): string {
  switch (stop.kind) {
    case 'hero':
      return renderHeroBody(content.profile);
    case 'about':
      return renderAboutBody(content.profile);
    case 'experience':
      return renderExperienceBody(content.experiences);
    case 'projects':
      return renderProjectsBody(content.projects, base);
    case 'contact':
      return renderContactBody(content.profile, base);
    default: {
      const unsupported: never = stop.kind;
      throw new Error(`Tipo di tappa non supportato: ${String(unsupported)}`);
    }
  }
}

function renderHeroBody(profile: Profile): string {
  const initials = getInitials(profile.name);
  const availability = profile.availability
    ? `<div class="passport__fact">
          <dt>Disponibilità</dt>
          <dd><span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(profile.availability)}</span></dd>
        </div>`
    : '';

  return `<div class="hero">
        <div class="passport" data-reveal>
          <div class="passport__head">
            <span class="passport__seal" aria-hidden="true">${escapeHtml(initials)}</span>
            <div class="passport__identity">
              <p class="passport__name">${escapeHtml(profile.name)}</p>
              <p class="passport__role">${escapeHtml(profile.role)}</p>
            </div>
          </div>
          <dl class="passport__facts">
            <div class="passport__fact">
              <dt>Base</dt>
              <dd>${icons.pin}<span>${escapeHtml(profile.location)}</span></dd>
            </div>
            ${availability}
          </dl>
        </div>
        <div class="hero__actions" data-reveal>
          <a class="button button--primary" href="#projects"><span>Esplora i progetti</span>${icons.arrowDown}</a>
          <a class="button button--secondary" href="#about"><span>Il mio metodo</span>${icons.arrowRight}</a>
          <button type="button" class="button button--secondary" data-scene-load hidden><span>Carica la scena 3D</span>${icons.compass}</button>
        </div>
        <p class="hero__cue" aria-hidden="true"><span class="hero__cue-track"><span class="hero__cue-dot"></span></span>Scorri lungo il percorso</p>
      </div>`;
}

function renderAboutBody(profile: Profile): string {
  const paragraphs = profile.bio
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join('\n          ');
  const totalSkills = profile.skills.reduce((total, group) => total + group.items.length, 0);
  const skillGroups = profile.skills
    .map((group, index) => renderSkillGroup(group, index + 1))
    .join('\n          ');

  return `<div class="prose" data-reveal>
          ${paragraphs}
        </div>
        <div class="section-block" data-reveal>
          <div class="section-block__header">
            <h3 class="section-block__title">Competenze</h3>
            <p class="section-block__meta">${profile.skills.length} aree · ${totalSkills} voci</p>
          </div>
          <div class="skill-index">
            ${skillGroups}
          </div>
        </div>`;
}

function renderSkillGroup(group: SkillGroup, position: number): string {
  const items = group.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const titleId = `skill-${group.id}`;

  return `<section class="skill-group" aria-labelledby="${titleId}">
            <div class="skill-group__head">
              <span class="skill-group__num" aria-hidden="true">${formatIndex(position)}</span>
              <h4 class="skill-group__title" id="${titleId}">${escapeHtml(group.title)}</h4>
            </div>
            <ul class="skill-group__items" role="list">${items}</ul>
          </section>`;
}

function renderExperienceBody(experiences: readonly Experience[]): string {
  const items = experiences.map((entry) => renderExperienceItem(entry)).join('\n          ');

  return `<ol class="timeline" role="list">
          ${items}
        </ol>`;
}

function renderExperienceItem(entry: Experience): string {
  const titleId = `experience-${entry.id}-title`;
  const highlights = entry.highlights?.length
    ? `<ul class="timeline__highlights" role="list">${entry.highlights
        .map((highlight) => `<li>${escapeHtml(highlight)}</li>`)
        .join('')}</ul>`
    : '';
  const stack = entry.stack?.length
    ? `<ul class="tag-list" role="list" aria-label="Stack: ${escapeHtml(entry.company)}">${entry.stack
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join('')}</ul>`
    : '';

  return `<li class="timeline__item" data-reveal>
            <div class="timeline__aside">
              <p class="timeline__period">${escapeHtml(entry.period)}</p>
              <p class="timeline__location">${icons.pin}<span>${escapeHtml(entry.location)}</span></p>
            </div>
            <div class="timeline__rail" aria-hidden="true"><span class="timeline__dot"></span></div>
            <article class="timeline__content" aria-labelledby="${titleId}">
              <p class="timeline__company">${escapeHtml(entry.company)}</p>
              <h3 class="timeline__role" id="${titleId}">${escapeHtml(entry.role)}</h3>
              <p class="timeline__summary">${escapeHtml(entry.summary)}</p>
              ${highlights}
              ${stack}
            </article>
          </li>`;
}

function getFilterCategories(projects: readonly Project[]): readonly ProjectCategory[] {
  return PROJECT_CATEGORIES.filter((category) =>
    projects.some((project) => project.category === category),
  );
}

function renderProjectFilters(projects: readonly Project[]): string {
  const categories = getFilterCategories(projects);

  if (categories.length < 2) {
    return '';
  }

  const buttons = [
    `<button type="button" class="filter-chip" data-project-filter="all" aria-pressed="true" aria-controls="progetti-elenco"><span class="filter-chip__label">Tutti</span><span class="filter-chip__count" aria-hidden="true">${projects.length}</span></button>`,
    ...categories.map((category) => {
      const count = projects.filter((project) => project.category === category).length;
      return `<button type="button" class="filter-chip" data-project-filter="${category}" aria-pressed="false" aria-controls="progetti-elenco"><span class="filter-chip__label">${escapeHtml(PROJECT_CATEGORY_LABELS[category])}</span><span class="filter-chip__count" aria-hidden="true">${count}</span></button>`;
    }),
  ].join('\n            ');

  return `<div class="project-filters" data-project-filters role="group" aria-label="Filtra i progetti per categoria" hidden>
            ${buttons}
          </div>`;
}

function renderProjectsBody(projects: readonly Project[], base: string): string {
  const featuredCount = projects.filter((project) => project.featured).length;
  const cards = projects
    .map((project, index) => renderProjectCard(project, base, index))
    .join('\n          ');

  return `<div class="project-index" data-reveal>
          <div class="project-index__row">
            <p class="project-index__label">Indice dei progetti</p>
            <p class="project-index__meta" data-project-count aria-live="polite" aria-atomic="true">${projects.length} progetti personali · ${featuredCount} in evidenza</p>
          </div>
          ${renderProjectFilters(projects)}
        </div>
        <div class="project-grid" id="progetti-elenco" data-project-grid>
          ${cards}
          <p class="project-empty" data-project-empty hidden>Nessun progetto in questa categoria. Prova con un altro filtro.</p>
        </div>`;
}

function renderProjectCard(project: Project, base: string, index: number): string {
  const titleId = `project-${project.slug}-title`;
  const categoryLabel = PROJECT_CATEGORY_LABELS[project.category];
  const featured = project.featured
    ? `<span class="project-card__featured"><span class="project-card__featured-dot" aria-hidden="true"></span>In evidenza</span>`
    : '';
  const stack = project.stack.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  const attributes = renderAttributes({
    class: project.featured ? 'project-card project-card--featured' : 'project-card',
    id: `progetto-${project.slug}`,
    'data-project': project.slug,
    'data-project-card': project.slug,
    'data-category': project.category,
    'aria-labelledby': titleId,
    'data-reveal': true,
  });

  return `<article${attributes}>
            ${renderProjectVisual(project, base, index)}
            <div class="project-card__body">
              <div class="project-card__topline">
                <p class="project-card__meta">
                  <span class="project-card__category">${escapeHtml(categoryLabel)}</span>
                  <span class="project-card__sep" aria-hidden="true">/</span>
                  <time datetime="${project.year}">${project.year}</time>
                </p>
                ${featured}
              </div>
              <h3 class="project-card__title" id="${titleId}">${escapeHtml(project.title)}</h3>
              <p class="project-card__summary">${escapeHtml(project.summary)}</p>
              <ul class="tag-list project-card__stack" role="list" aria-label="Stack del progetto">${stack}</ul>
              ${renderProjectActions(project)}
            </div>
          </article>`;
}

function renderProjectVisual(project: Project, base: string, index: number): string {
  const media = project.media?.[0];
  const number = `<span class="project-card__number" aria-hidden="true">${formatIndex(index + 1)}</span>`;

  if (!media) {
    return `<figure class="project-card__visual project-card__visual--plate">${number}${renderProjectPlate(project.category, project.slug, project.title)}</figure>`;
  }

  if (media.type === 'image') {
    const attributes = renderAttributes({
      class: 'project-card__media',
      src: resolveAssetUrl(base, media.src),
      alt: media.alt,
      width: media.width,
      height: media.height,
      loading: 'lazy',
      decoding: 'async',
    });
    return `<figure class="project-card__visual">${number}<img${attributes}></figure>`;
  }

  const attributes = renderAttributes({
    class: 'project-card__media',
    src: resolveAssetUrl(base, media.src),
    controls: true,
    preload: media.preload,
    playsinline: true,
    'data-lazy-poster': resolveAssetUrl(base, media.poster),
    width: media.width,
    height: media.height,
    'aria-label': media.alt,
    'data-lazy-video': true,
  });
  return `<figure class="project-card__visual">${number}<video${attributes}>${escapeHtml(media.alt)}</video></figure>`;
}

function renderProjectActions(project: Project): string {
  const actions: string[] = [
    `<a class="project-card__open" href="?progetto=${encodeURIComponent(project.slug)}" data-project-open="${escapeHtml(project.slug)}" aria-haspopup="dialog"><span>Apri la scheda<span class="visually-hidden"> di ${escapeHtml(project.title)}</span></span>${icons.arrowRight}</a>`,
  ];

  if (project.links.live) {
    const attributes = renderAttributes({
      class: 'text-link',
      href: project.links.live,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    actions.push(
      `<a${attributes}>${icons.arrowUpRight}<span class="link-underline">Apri il progetto</span><span class="visually-hidden"> (si apre in una nuova scheda)</span></a>`,
    );
  }

  if (project.links.github) {
    const attributes = renderAttributes({
      class: 'text-link',
      href: project.links.github,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    actions.push(
      `<a${attributes}>${icons.arrowUpRight}<span class="link-underline">Codice su GitHub</span><span class="visually-hidden"> (si apre in una nuova scheda)</span></a>`,
    );
  }

  return `<div class="project-card__actions">${actions.join('')}</div>`;
}

function renderProjectDialogs(projects: readonly Project[], base: string): string {
  return projects.map((project) => renderProjectDialog(project, base)).join('\n');
}

function renderProjectDialog(project: Project, base: string): string {
  const slug = project.slug;
  const titleId = `project-dialog-${slug}-title`;
  const categoryLabel = PROJECT_CATEGORY_LABELS[project.category];
  const featured = project.featured
    ? `<span class="project-dialog__featured"><span class="project-dialog__featured-dot" aria-hidden="true"></span>In evidenza</span>`
    : '';
  const stack = project.stack.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return `<dialog class="project-dialog" id="progetto-dialog-${slug}" data-project-dialog="${slug}" data-category="${project.category}" aria-labelledby="${titleId}" data-lenis-prevent>
  <article class="project-dialog__surface">
    <header class="project-dialog__header">
      <div class="project-dialog__heading">
        <p class="project-dialog__meta">
          <span class="project-dialog__category">${escapeHtml(categoryLabel)}</span>
          <span class="project-dialog__sep" aria-hidden="true">/</span>
          <time datetime="${project.year}">${project.year}</time>
          ${featured}
        </p>
        <h2 class="project-dialog__title" id="${titleId}">${escapeHtml(project.title)}</h2>
      </div>
      <button type="button" class="project-dialog__close" data-project-close autofocus>
        ${icons.close}
        <span>Chiudi<span class="visually-hidden"> la scheda di ${escapeHtml(project.title)}</span></span>
      </button>
    </header>
    <div class="project-dialog__layout">
      <div class="project-dialog__media-column">
        ${renderProjectDialogMedia(project, base)}
      </div>
      <div class="project-dialog__content">
        <p class="project-dialog__summary">${escapeHtml(project.summary)}</p>
        <div class="project-dialog__sections">
          <section class="project-dialog__section" aria-labelledby="project-dialog-${slug}-problem">
            <h3 class="project-dialog__section-title" id="project-dialog-${slug}-problem">Il problema</h3>
            <p>${escapeHtml(project.problem)}</p>
          </section>
          <section class="project-dialog__section" aria-labelledby="project-dialog-${slug}-solution">
            <h3 class="project-dialog__section-title" id="project-dialog-${slug}-solution">La soluzione</h3>
            <p>${escapeHtml(project.solution)}</p>
          </section>
          <section class="project-dialog__section" aria-labelledby="project-dialog-${slug}-stack">
            <h3 class="project-dialog__section-title" id="project-dialog-${slug}-stack">Stack</h3>
            <ul class="tag-list" role="list" aria-label="Stack del progetto">${stack}</ul>
          </section>
        </div>
        ${renderProjectDialogActions(project)}
      </div>
    </div>
  </article>
</dialog>`;
}

function renderProjectDialogMedia(project: Project, base: string): string {
  const media = project.media;

  if (!media || media.length === 0) {
    return `<figure class="project-dialog__figure">${renderProjectPlate(project.category, project.slug, project.title, 'project-dialog-plate')}</figure>`;
  }

  return media.map((item) => renderProjectDialogMediaItem(item, base)).join('\n        ');
}

function renderProjectDialogMediaItem(media: Media, base: string): string {
  if (media.type === 'image') {
    const attributes = renderAttributes({
      class: 'project-dialog__media',
      'data-lazy-src': resolveAssetUrl(base, media.src),
      alt: media.alt,
      width: media.width,
      height: media.height,
      loading: 'lazy',
      decoding: 'async',
    });
    return `<figure class="project-dialog__figure"><img${attributes}></figure>`;
  }

  const attributes = renderAttributes({
    class: 'project-dialog__media',
    'data-lazy-src': resolveAssetUrl(base, media.src),
    'data-lazy-poster': resolveAssetUrl(base, media.poster),
    width: media.width,
    height: media.height,
    controls: true,
    preload: media.preload,
    playsinline: true,
    'aria-label': media.alt,
    'data-lazy-video': true,
  });
  return `<figure class="project-dialog__figure"><video${attributes}>${escapeHtml(media.alt)}</video></figure>`;
}

function renderProjectDialogActions(project: Project): string {
  const links: string[] = [];

  if (project.links.live) {
    const attributes = renderAttributes({
      class: 'button button--primary',
      href: project.links.live,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    links.push(
      `<a${attributes}><span>Apri il progetto<span class="visually-hidden"> (si apre in una nuova scheda)</span></span>${icons.arrowUpRight}</a>`,
    );
  }

  if (project.links.github) {
    const attributes = renderAttributes({
      class: 'button button--secondary',
      href: project.links.github,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    links.push(
      `<a${attributes}><span>Codice su GitHub<span class="visually-hidden"> (si apre in una nuova scheda)</span></span>${icons.arrowUpRight}</a>`,
    );
  }

  if (links.length === 0) {
    return `<div class="project-dialog__actions"><p class="project-dialog__links-note">Demo e codice non pubblici al momento.</p></div>`;
  }

  return `<div class="project-dialog__actions">${links.join('')}</div>`;
}

function getContactChannels(profile: Profile, base: string): readonly ContactChannel[] {
  const channels: ContactChannel[] = [];

  if (profile.contacts.email) {
    channels.push({
      id: 'email',
      label: 'Email',
      value: profile.contacts.email,
      href: `mailto:${profile.contacts.email}`,
      icon: icons.mail,
      external: false,
      download: false,
    });
  }

  if (profile.socials.github) {
    channels.push({
      id: 'github',
      label: 'GitHub',
      value: formatLinkLabel(profile.socials.github),
      href: profile.socials.github,
      icon: icons.code,
      external: true,
      download: false,
    });
  }

  if (profile.socials.linkedin) {
    channels.push({
      id: 'linkedin',
      label: 'LinkedIn',
      value: formatLinkLabel(profile.socials.linkedin),
      href: profile.socials.linkedin,
      icon: icons.contact,
      external: true,
      download: false,
    });
  }

  if (profile.cvUrl) {
    channels.push({
      id: 'cv',
      label: 'Curriculum',
      value: 'Scarica il CV in PDF',
      href: resolveAssetUrl(base, profile.cvUrl),
      icon: icons.download,
      external: false,
      download: true,
    });
  }

  return channels;
}

function renderContactChannel(channel: ContactChannel): string {
  const attributes = renderAttributes({
    class: 'channel-link',
    href: channel.href,
    target: channel.external ? '_blank' : null,
    rel: channel.external ? 'noopener noreferrer' : null,
    download: channel.download ? true : null,
    'data-channel': channel.id,
  });
  const newTab = channel.external
    ? '<span class="visually-hidden"> (si apre in una nuova scheda)</span>'
    : '';
  const arrow = channel.external ? icons.arrowUpRight : icons.arrowRight;

  return `<a${attributes}>
                  <span class="channel-link__icon" aria-hidden="true">${channel.icon}</span>
                  <span class="channel-link__text">
                    <span class="channel-link__label">${escapeHtml(channel.label)}</span>
                    <span class="channel-link__value">${escapeHtml(channel.value)}${newTab}</span>
                  </span>
                  <span class="channel-link__arrow" aria-hidden="true">${arrow}</span>
                </a>`;
}

function renderContactChannelItem(channel: ContactChannel): string {
  const link = renderContactChannel(channel);

  if (channel.id !== 'email') {
    return `<li>
                ${link}
              </li>`;
  }

  return `<li class="channel-row">
                ${link}
                <button type="button" class="copy-button" data-copy-email="${escapeHtml(channel.value)}" aria-label="Copia indirizzo email" hidden>
                  <span class="copy-button__icon copy-button__icon--copy" aria-hidden="true">${icons.copy}</span>
                  <span class="copy-button__icon copy-button__icon--done" aria-hidden="true">${icons.check}</span>
                  <span class="copy-button__label" data-copy-label>Copia</span>
                </button>
                <span class="copy-feedback" data-copy-feedback role="status" aria-live="polite" hidden></span>
              </li>`;
}

function renderContactBody(profile: Profile, base: string): string {
  const channels = getContactChannels(profile, base);
  const availability = profile.availability
    ? `<div>
              <dt>Disponibilità</dt>
              <dd><span class="status-dot" aria-hidden="true"></span><span>${escapeHtml(profile.availability)}</span></dd>
            </div>`
    : '';
  const channelsMarkup =
    channels.length > 0
      ? `<ul class="channel-list" role="list">
              ${channels.map((channel) => renderContactChannelItem(channel)).join('\n              ')}
            </ul>`
      : `<div class="contact-pending">
              <p class="contact-pending__title">Recapiti in arrivo</p>
              <p class="contact-pending__copy">I recapiti reali — email, GitHub, LinkedIn e CV — saranno attivati qui appena disponibili.</p>
            </div>`;

  return `<div class="contact-sheet" data-reveal>
          <span class="contact-sheet__stamp" aria-hidden="true">${icons.compass}</span>
          <dl class="contact-facts">
            <div>
              <dt>Base</dt>
              <dd>${escapeHtml(profile.location)}</dd>
            </div>
            ${availability}
          </dl>
          <div class="contact-sheet__divider" aria-hidden="true"></div>
          ${channelsMarkup}
        </div>`;
}

function renderFooter(profile: Profile, year: number): string {
  return `<footer class="site-footer">
  <div class="site-footer__inner">
    <p class="site-footer__brand">
      <span class="site-footer__mark" aria-hidden="true">${icons.compass}</span>
      <span>${escapeHtml(profile.name)}</span>
    </p>
    <p class="site-footer__note">Atlante di fine estate · © ${year} ${escapeHtml(profile.name)}</p>
    <a class="site-footer__top" href="#hero"><span class="link-underline">Torna all’inizio</span>${icons.arrowUp}</a>
  </div>
</footer>`;
}
