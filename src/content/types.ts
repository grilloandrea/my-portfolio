export const PROJECT_CATEGORIES = ['web-app', 'app', 'tool', 'experiment'] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const PROJECT_CATEGORY_LABELS = {
  'web-app': 'Web app',
  app: 'App',
  tool: 'Strumento',
  experiment: 'Esperimento',
} as const satisfies Readonly<Record<ProjectCategory, string>>;

export const JOURNEY_STOP_KINDS = ['hero', 'about', 'experience', 'projects', 'contact'] as const;
export type JourneyStopKind = (typeof JOURNEY_STOP_KINDS)[number];

export const JOURNEY_LAYOUTS = ['left', 'right'] as const;
export type JourneyLayout = (typeof JOURNEY_LAYOUTS)[number];

export const LANDMARK_KINDS = ['gate', 'studio', 'depot', 'pavilion', 'lookout'] as const;
export type LandmarkKind = (typeof LANDMARK_KINDS)[number];

export const SCENE_ACCENTS = ['terracotta', 'ochre', 'sage', 'sky', 'stone'] as const;
export type SceneAccent = (typeof SCENE_ACCENTS)[number];

export const MEDIA_TYPES = ['image', 'video'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export interface ImageMedia {
  readonly type: 'image';
  /** Percorso relativo a `public/`, senza slash iniziale. */
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

export interface VideoMedia {
  readonly type: 'video';
  /** Percorso relativo a `public/`, senza slash iniziale. */
  readonly src: string;
  readonly alt: string;
  /** Immagine mostrata prima dell'avvio esplicito. */
  readonly poster: string;
  readonly width: number;
  readonly height: number;
  /** Nessun autoplay: il caricamento parte solo su richiesta. */
  readonly preload: 'none';
}

export type Media = ImageMedia | VideoMedia;

/** Hint opzionali per il tratto di curva; i campi assenti usano i default di `route.ts`. */
export interface RouteHint {
  readonly length?: number;
  readonly turn?: number;
  readonly rise?: number;
}

export interface JourneyScene {
  readonly landmark: LandmarkKind;
  readonly accent: SceneAccent;
  readonly seed: number;
}

export interface JourneyStop {
  readonly id: string;
  readonly kind: JourneyStopKind;
  readonly navLabel: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly intro: string;
  readonly layout: JourneyLayout;
  readonly scene: JourneyScene;
  readonly route?: RouteHint;
}

export interface ProjectLinks {
  readonly live: string | null;
  readonly github: string | null;
}

export interface Project {
  readonly slug: string;
  readonly title: string;
  readonly category: ProjectCategory;
  readonly year: number;
  readonly summary: string;
  readonly problem: string;
  readonly solution: string;
  readonly stack: readonly string[];
  /** Prima voce = anteprima card. Assente finché non esistono media reali. */
  readonly media?: readonly Media[];
  readonly links: ProjectLinks;
  readonly featured: boolean;
}

export interface Experience {
  readonly id: string;
  readonly role: string;
  readonly company: string;
  readonly period: string;
  readonly location: string;
  readonly summary: string;
  /** Dettagli factuali opzionali: il CV può non elencarli. */
  readonly highlights?: readonly string[];
  readonly stack?: readonly string[];
}

export interface SkillGroup {
  readonly id: string;
  readonly title: string;
  readonly items: readonly string[];
}

export interface ContactDetails {
  readonly email: string | null;
}

export interface SocialLinks {
  readonly github: string | null;
  readonly linkedin: string | null;
}

export interface Profile {
  readonly name: string;
  readonly role: string;
  readonly location: string;
  readonly availability: string | null;
  readonly bio: readonly string[];
  readonly skills: readonly SkillGroup[];
  readonly contacts: ContactDetails;
  readonly socials: SocialLinks;
  readonly siteUrl: string | null;
  readonly cvUrl: string | null;
}

export interface PortfolioContent {
  readonly profile: Profile;
  readonly experiences: readonly Experience[];
  readonly projects: readonly Project[];
  readonly stops: readonly JourneyStop[];
}
