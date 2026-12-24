import { PROJECT_CATEGORY_LABELS } from '../content/types.ts';
import type {
  Experience,
  JourneyStop,
  PortfolioContent,
  Profile,
  Project,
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

/** Titolo, descrizione e robots finché i contenuti sono placeholder (#13). */
export function renderHeadTags(content: PortfolioContent): string {
  const { profile } = content;
  const title = `${profile.name} — ${profile.role}`;
  const description = `${profile.name} — ${profile.role}. Profilo, esperienze, progetti personali e contatti.`;

  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    '<meta name="robots" content="noindex" />',
  ].join('\n    ');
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
    <header class="stop__header">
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
        <div class="passport">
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
        <div class="hero__actions">
          <a class="button button--primary" href="#projects"><span>Esplora i progetti</span>${icons.arrowDown}</a>
          <a class="button button--secondary" href="#about"><span>Il mio metodo</span>${icons.arrowRight}</a>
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

  return `<div class="prose">
          ${paragraphs}
        </div>
        <div class="section-block">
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
  const highlights = entry.highlights
    .map((highlight) => `<li>${escapeHtml(highlight)}</li>`)
    .join('');
  const stack = entry.stack.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return `<li class="timeline__item">
            <div class="timeline__aside">
              <p class="timeline__period">${escapeHtml(entry.period)}</p>
              <p class="timeline__location">${icons.pin}<span>${escapeHtml(entry.location)}</span></p>
            </div>
            <div class="timeline__rail" aria-hidden="true"><span class="timeline__dot"></span></div>
            <article class="timeline__content" aria-labelledby="${titleId}">
              <p class="timeline__company">${escapeHtml(entry.company)}</p>
              <h3 class="timeline__role" id="${titleId}">${escapeHtml(entry.role)}</h3>
              <p class="timeline__summary">${escapeHtml(entry.summary)}</p>
              <ul class="timeline__highlights" role="list">${highlights}</ul>
              <ul class="tag-list" role="list" aria-label="Stack: ${escapeHtml(entry.company)}">${stack}</ul>
            </article>
          </li>`;
}

function renderProjectsBody(projects: readonly Project[], base: string): string {
  const featuredCount = projects.filter((project) => project.featured).length;
  const cards = projects.map((project) => renderProjectCard(project, base)).join('\n          ');

  return `<div class="project-index">
          <p class="project-index__label">Indice dei progetti</p>
          <p class="project-index__meta">${projects.length} progetti personali · ${featuredCount} in evidenza</p>
        </div>
        <div class="project-grid">
          ${cards}
        </div>`;
}

function renderProjectCard(project: Project, base: string): string {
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
    'data-category': project.category,
    'aria-labelledby': titleId,
  });

  return `<article${attributes}>
            ${renderProjectVisual(project, base)}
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
              ${renderProjectLinks(project)}
            </div>
          </article>`;
}

function renderProjectVisual(project: Project, base: string): string {
  const media = project.media?.[0];

  if (!media) {
    return `<figure class="project-card__visual project-card__visual--plate">${renderProjectPlate(project.category, project.slug, project.title)}</figure>`;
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
    return `<figure class="project-card__visual"><img${attributes}></figure>`;
  }

  const attributes = renderAttributes({
    class: 'project-card__media',
    controls: true,
    preload: media.preload,
    playsinline: true,
    poster: resolveAssetUrl(base, media.poster),
    width: media.width,
    height: media.height,
    'aria-label': media.alt,
  });
  return `<figure class="project-card__visual"><video${attributes}>${escapeHtml(media.alt)}</video></figure>`;
}

function renderProjectLinks(project: Project): string {
  const links: string[] = [];

  if (project.links.live) {
    const attributes = renderAttributes({
      class: 'text-link',
      href: project.links.live,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    links.push(
      `<a${attributes}>${icons.arrowUpRight}<span>Apri il progetto</span><span class="visually-hidden"> (si apre in una nuova scheda)</span></a>`,
    );
  }

  if (project.links.github) {
    const attributes = renderAttributes({
      class: 'text-link',
      href: project.links.github,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    links.push(
      `<a${attributes}>${icons.arrowUpRight}<span>Codice su GitHub</span><span class="visually-hidden"> (si apre in una nuova scheda)</span></a>`,
    );
  }

  if (links.length === 0) {
    return '';
  }

  return `<div class="project-card__links">${links.join('')}</div>`;
}

function getContactChannels(profile: Profile, base: string): readonly ContactChannel[] {
  const channels: ContactChannel[] = [];

  if (profile.contacts.email) {
    channels.push({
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
  });
  const newTab = channel.external
    ? '<span class="visually-hidden"> (si apre in una nuova scheda)</span>'
    : '';
  const arrow = channel.external ? icons.arrowUpRight : icons.arrowRight;

  return `<li>
                <a${attributes}>
                  <span class="channel-link__icon" aria-hidden="true">${channel.icon}</span>
                  <span class="channel-link__text">
                    <span class="channel-link__label">${escapeHtml(channel.label)}</span>
                    <span class="channel-link__value">${escapeHtml(channel.value)}${newTab}</span>
                  </span>
                  <span class="channel-link__arrow" aria-hidden="true">${arrow}</span>
                </a>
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
              ${channels.map((channel) => renderContactChannel(channel)).join('\n              ')}
            </ul>`
      : `<div class="contact-pending">
              <p class="contact-pending__title">Recapiti in arrivo</p>
              <p class="contact-pending__copy">I recapiti reali — email, GitHub, LinkedIn e CV — saranno attivati qui appena disponibili.</p>
            </div>`;

  return `<div class="contact-sheet">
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
    <a class="site-footer__top" href="#hero"><span>Torna all’inizio</span>${icons.arrowUp}</a>
  </div>
</footer>`;
}
