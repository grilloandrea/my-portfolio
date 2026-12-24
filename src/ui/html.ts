const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Converte testo o valore di attributo in HTML sicuro. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

export type AttributeValue = string | number | boolean | null | undefined;

/** Serializza solo gli attributi definiti; `true` produce un attributo booleano. */
export function renderAttributes(attributes: Readonly<Record<string, AttributeValue>>): string {
  const rendered: string[] = [];

  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) {
      continue;
    }
    if (value === true) {
      rendered.push(name);
      continue;
    }
    rendered.push(`${name}="${escapeHtml(String(value))}"`);
  }

  return rendered.length > 0 ? ` ${rendered.join(' ')}` : '';
}

export function joinClassNames(
  ...classNames: readonly (string | false | null | undefined)[]
): string {
  return classNames.filter((className): className is string => Boolean(className)).join(' ');
}
