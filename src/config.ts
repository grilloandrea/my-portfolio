const FALLBACK_BASE = '/';

export function normalizeBasePath(base: string): string {
  const trimmed = base.trim();
  if (trimmed === '' || trimmed === '/') {
    return FALLBACK_BASE;
  }
  if (trimmed === './' || trimmed === '.') {
    return './';
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
}

export const BASE_PATH = normalizeBasePath(import.meta.env.BASE_URL);

export const siteConfig = {
  lang: 'it',
  locale: 'it-IT',
  themeColor: '#f4efe5',
  projectQueryParam: 'progetto',
} as const;

/** Risolve un percorso relativo a `public/` rispettando la base di pubblicazione. */
export function assetUrl(path: string): string {
  const relativePath = path.replace(/^\/+/, '');
  return `${BASE_PATH}${relativePath}`;
}
