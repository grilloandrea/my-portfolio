import { experiences } from './experience.ts';
import { stops } from './journey.ts';
import { profile } from './profile.ts';
import { projects } from './projects.ts';
import {
  JOURNEY_LAYOUTS,
  JOURNEY_STOP_KINDS,
  LANDMARK_KINDS,
  MEDIA_TYPES,
  PROJECT_CATEGORIES,
  SCENE_ACCENTS,
} from './types.ts';
import type {
  Experience,
  JourneyScene,
  JourneyStop,
  Media,
  PortfolioContent,
  Profile,
  Project,
  ProjectLinks,
  RouteHint,
} from './types.ts';

export { experiences, profile, projects, stops };

export interface ContentValidationIssue {
  readonly path: string;
  readonly message: string;
}

export class ContentValidationError extends Error {
  readonly issues: readonly ContentValidationIssue[];

  constructor(issues: readonly ContentValidationIssue[]) {
    super(
      `Contenuti non validi (${issues.length}):\n` +
        issues.map((issue) => `- ${issue.path}: ${issue.message}`).join('\n'),
    );
    this.name = 'ContentValidationError';
    this.issues = issues;
  }
}

type ValidationIssues = ContentValidationIssue[];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ASSET_SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTP_PROTOCOLS = new Set(['http:', 'https:']);
const MIN_PROJECT_YEAR = 2000;
const MAX_PROJECT_YEAR = 2100;

function addIssue(issues: ValidationIssues, path: string, message: string): void {
  issues.push({ path, message });
}

function isList(values: readonly unknown[]): boolean {
  return Array.isArray(values);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG_PATTERN.test(value);
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (options as readonly string[]).includes(value);
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() !== value) {
    return false;
  }
  try {
    const url = new URL(value);
    return HTTP_PROTOCOLS.has(url.protocol) && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function isAssetPath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) {
    return false;
  }
  return value.split('/').every((segment) => ASSET_SEGMENT_PATTERN.test(segment));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function validateText(issues: ValidationIssues, path: string, value: unknown): void {
  if (!isNonEmptyString(value)) {
    addIssue(issues, path, 'deve essere un testo non vuoto.');
  }
}

function validateSlug(issues: ValidationIssues, path: string, value: unknown): value is string {
  if (!isSlug(value)) {
    addIssue(
      issues,
      path,
      'deve essere uno slug kebab-case (lettere minuscole, numeri e trattini).',
    );
    return false;
  }
  return true;
}

function validateStringList(
  issues: ValidationIssues,
  path: string,
  values: readonly string[],
): void {
  if (!isList(values) || values.length === 0) {
    addIssue(issues, path, 'deve essere una lista con almeno un elemento.');
    return;
  }
  values.forEach((value, index) => {
    if (!isNonEmptyString(value)) {
      addIssue(issues, `${path}[${index}]`, 'deve essere un testo non vuoto.');
    }
  });
}

function validateNullableUrl(issues: ValidationIssues, path: string, value: unknown): void {
  if (value !== null && !isHttpUrl(value)) {
    addIssue(issues, path, 'deve essere un URL http(s) valido oppure null.');
  }
}

function validateNullableAssetPath(issues: ValidationIssues, path: string, value: unknown): void {
  if (value !== null && !isAssetPath(value)) {
    addIssue(
      issues,
      path,
      'deve essere un percorso relativo ad asset (senza slash iniziale, schema o "..") oppure null.',
    );
  }
}

function validateProfile(value: Profile, issues: ValidationIssues): void {
  validateText(issues, 'profile.name', value.name);
  validateText(issues, 'profile.role', value.role);
  validateText(issues, 'profile.location', value.location);
  if (value.availability !== null) {
    validateText(issues, 'profile.availability', value.availability);
  }
  validateStringList(issues, 'profile.bio', value.bio);

  if (!isList(value.skills) || value.skills.length === 0) {
    addIssue(issues, 'profile.skills', 'deve contenere almeno un gruppo di competenze.');
  } else {
    const skillGroupIds = new Set<string>();
    value.skills.forEach((group, index) => {
      const path = `profile.skills[${index}]`;
      if (validateSlug(issues, `${path}.id`, group.id)) {
        if (skillGroupIds.has(group.id)) {
          addIssue(issues, `${path}.id`, `id duplicato: "${group.id}".`);
        }
        skillGroupIds.add(group.id);
      }
      validateText(issues, `${path}.title`, group.title);
      validateStringList(issues, `${path}.items`, group.items);
    });
  }

  const email: unknown = value.contacts.email;
  if (email !== null && !(typeof email === 'string' && EMAIL_PATTERN.test(email))) {
    addIssue(
      issues,
      'profile.contacts.email',
      'deve essere un indirizzo email valido oppure null.',
    );
  }
  validateNullableUrl(issues, 'profile.socials.github', value.socials.github);
  validateNullableUrl(issues, 'profile.socials.linkedin', value.socials.linkedin);
  validateNullableUrl(issues, 'profile.siteUrl', value.siteUrl);
  validateNullableAssetPath(issues, 'profile.cvUrl', value.cvUrl);
}

function validateExperiences(entries: readonly Experience[], issues: ValidationIssues): void {
  if (!isList(entries) || entries.length === 0) {
    addIssue(issues, 'experiences', 'deve contenere almeno un’esperienza.');
    return;
  }
  const ids = new Set<string>();
  entries.forEach((entry, index) => {
    const path = `experiences[${index}]`;
    if (validateSlug(issues, `${path}.id`, entry.id)) {
      if (ids.has(entry.id)) {
        addIssue(issues, `${path}.id`, `id duplicato: "${entry.id}".`);
      }
      ids.add(entry.id);
    }
    validateText(issues, `${path}.role`, entry.role);
    validateText(issues, `${path}.company`, entry.company);
    validateText(issues, `${path}.period`, entry.period);
    validateText(issues, `${path}.location`, entry.location);
    validateText(issues, `${path}.summary`, entry.summary);
    if (entry.highlights !== undefined) {
      validateStringList(issues, `${path}.highlights`, entry.highlights);
    }
    if (entry.stack !== undefined) {
      validateStringList(issues, `${path}.stack`, entry.stack);
    }
  });
}

function validateProjectLinks(links: ProjectLinks, path: string, issues: ValidationIssues): void {
  validateNullableUrl(issues, `${path}.live`, links.live);
  validateNullableUrl(issues, `${path}.github`, links.github);
}

function validateMediaItem(item: Media, path: string, issues: ValidationIssues): void {
  if (!isOneOf(MEDIA_TYPES, item.type)) {
    addIssue(
      issues,
      `${path}.type`,
      `tipo non riconosciuto; valori ammessi: ${MEDIA_TYPES.join(', ')}.`,
    );
    return;
  }
  if (!isAssetPath(item.src)) {
    addIssue(
      issues,
      `${path}.src`,
      'deve essere un percorso relativo ad asset (senza slash iniziale, schema o "..").',
    );
  }
  if (!isNonEmptyString(item.alt)) {
    addIssue(issues, `${path}.alt`, 'deve descrivere il contenuto media.');
  }
  if (!isPositiveInteger(item.width)) {
    addIssue(issues, `${path}.width`, 'deve essere un intero positivo.');
  }
  if (!isPositiveInteger(item.height)) {
    addIssue(issues, `${path}.height`, 'deve essere un intero positivo.');
  }
  if (item.type === 'video') {
    if (!isAssetPath(item.poster)) {
      addIssue(
        issues,
        `${path}.poster`,
        'deve essere un percorso relativo ad asset (senza slash iniziale, schema o "..").',
      );
    }
    if (item.preload !== 'none') {
      addIssue(issues, `${path}.preload`, 'deve essere "none": il video parte solo su richiesta.');
    }
  }
}

function validateMediaList(media: readonly Media[], path: string, issues: ValidationIssues): void {
  if (!isList(media) || media.length === 0) {
    addIssue(issues, path, 'se presente, deve contenere almeno un elemento.');
    return;
  }
  media.forEach((item, index) => {
    validateMediaItem(item, `${path}[${index}]`, issues);
  });
}

function validateProjects(entries: readonly Project[], issues: ValidationIssues): void {
  if (!isList(entries) || entries.length === 0) {
    addIssue(issues, 'projects', 'deve contenere almeno un progetto.');
    return;
  }
  const slugs = new Set<string>();
  entries.forEach((project, index) => {
    const path = `projects[${index}]`;
    if (validateSlug(issues, `${path}.slug`, project.slug)) {
      if (slugs.has(project.slug)) {
        addIssue(issues, `${path}.slug`, `slug duplicato: "${project.slug}".`);
      }
      slugs.add(project.slug);
    }
    validateText(issues, `${path}.title`, project.title);
    if (!isOneOf(PROJECT_CATEGORIES, project.category)) {
      addIssue(
        issues,
        `${path}.category`,
        `categoria non riconosciuta; valori ammessi: ${PROJECT_CATEGORIES.join(', ')}.`,
      );
    }
    if (
      !Number.isInteger(project.year) ||
      project.year < MIN_PROJECT_YEAR ||
      project.year > MAX_PROJECT_YEAR
    ) {
      addIssue(
        issues,
        `${path}.year`,
        `deve essere un anno intero tra ${MIN_PROJECT_YEAR} e ${MAX_PROJECT_YEAR}.`,
      );
    }
    validateText(issues, `${path}.summary`, project.summary);
    validateText(issues, `${path}.problem`, project.problem);
    validateText(issues, `${path}.solution`, project.solution);
    validateStringList(issues, `${path}.stack`, project.stack);
    if (typeof project.featured !== 'boolean') {
      addIssue(issues, `${path}.featured`, 'deve essere un valore booleano.');
    }
    validateProjectLinks(project.links, `${path}.links`, issues);
    if (project.media !== undefined) {
      validateMediaList(project.media, `${path}.media`, issues);
    }
  });
}

function validateScene(scene: JourneyScene, path: string, issues: ValidationIssues): void {
  if (!isOneOf(LANDMARK_KINDS, scene.landmark)) {
    addIssue(
      issues,
      `${path}.landmark`,
      `landmark non riconosciuto; valori ammessi: ${LANDMARK_KINDS.join(', ')}.`,
    );
  }
  if (!isOneOf(SCENE_ACCENTS, scene.accent)) {
    addIssue(
      issues,
      `${path}.accent`,
      `accento non riconosciuto; valori ammessi: ${SCENE_ACCENTS.join(', ')}.`,
    );
  }
  if (!Number.isInteger(scene.seed) || scene.seed < 0) {
    addIssue(issues, `${path}.seed`, 'deve essere un intero maggiore o uguale a zero.');
  }
}

function validateRouteHint(route: RouteHint, path: string, issues: ValidationIssues): void {
  if (route.length !== undefined && !isPositiveFiniteNumber(route.length)) {
    addIssue(issues, `${path}.length`, 'deve essere un numero finito maggiore di zero.');
  }
  if (route.turn !== undefined && !isFiniteNumber(route.turn)) {
    addIssue(issues, `${path}.turn`, 'deve essere un numero finito.');
  }
  if (route.rise !== undefined && !isFiniteNumber(route.rise)) {
    addIssue(issues, `${path}.rise`, 'deve essere un numero finito.');
  }
}

function validateStops(entries: readonly JourneyStop[], issues: ValidationIssues): void {
  if (!isList(entries) || entries.length === 0) {
    addIssue(issues, 'stops', 'deve contenere almeno due tappe: "hero" e "contact".');
    return;
  }
  const ids = new Set<string>();
  entries.forEach((stop, index) => {
    const path = `stops[${index}]`;
    if (validateSlug(issues, `${path}.id`, stop.id)) {
      if (ids.has(stop.id)) {
        addIssue(issues, `${path}.id`, `id duplicato: "${stop.id}".`);
      }
      ids.add(stop.id);
    }
    if (!isOneOf(JOURNEY_STOP_KINDS, stop.kind)) {
      addIssue(
        issues,
        `${path}.kind`,
        `tipo di tappa non riconosciuto; valori ammessi: ${JOURNEY_STOP_KINDS.join(', ')}.`,
      );
    }
    validateText(issues, `${path}.navLabel`, stop.navLabel);
    validateText(issues, `${path}.eyebrow`, stop.eyebrow);
    validateText(issues, `${path}.title`, stop.title);
    validateText(issues, `${path}.intro`, stop.intro);
    if (!isOneOf(JOURNEY_LAYOUTS, stop.layout)) {
      addIssue(
        issues,
        `${path}.layout`,
        `layout non riconosciuto; valori ammessi: ${JOURNEY_LAYOUTS.join(', ')}.`,
      );
    }
    validateScene(stop.scene, `${path}.scene`, issues);
    if (stop.route !== undefined) {
      validateRouteHint(stop.route, `${path}.route`, issues);
    }
  });

  const first = entries[0];
  const last = entries[entries.length - 1];
  if (first && first.kind !== 'hero') {
    addIssue(issues, 'stops[0].kind', 'la prima tappa deve essere "hero".');
  }
  if (last && last.kind !== 'contact') {
    addIssue(issues, `stops[${entries.length - 1}].kind`, 'la tappa finale deve essere "contact".');
  }
  entries.forEach((stop, index) => {
    if (stop.kind === 'hero' && index !== 0) {
      addIssue(issues, `stops[${index}].kind`, '"hero" può comparire solo come prima tappa.');
    }
    if (stop.kind === 'contact' && index !== entries.length - 1) {
      addIssue(issues, `stops[${index}].kind`, '"contact" può comparire solo come ultima tappa.');
    }
  });
}

export function validateContent(content: PortfolioContent): ContentValidationIssue[] {
  const issues: ValidationIssues = [];
  validateProfile(content.profile, issues);
  validateExperiences(content.experiences, issues);
  validateProjects(content.projects, issues);
  validateStops(content.stops, issues);
  return issues;
}

export function assertContentValid(content: PortfolioContent): void {
  const issues = validateContent(content);
  if (issues.length > 0) {
    throw new ContentValidationError(issues);
  }
}

export const content: PortfolioContent = {
  profile,
  experiences,
  projects,
  stops,
};

assertContentValid(content);
