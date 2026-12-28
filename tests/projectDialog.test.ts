import { describe, expect, it } from 'vitest';
import { resolveProjectParam, updateProjectUrl } from '@/ui/projectDialog';

const SLUGS = ['arbiter-desk', 'it-helpdesk', 'rmp'];

describe('deep link progetti', () => {
  it('legge solo slug di progetto noti da ?progetto=', () => {
    expect(resolveProjectParam('?progetto=it-helpdesk', SLUGS)).toEqual({
      slug: 'it-helpdesk',
      hasParam: true,
    });
    expect(resolveProjectParam('progetto=rmp', SLUGS)).toEqual({
      slug: 'rmp',
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=inesistente', SLUGS)).toEqual({
      slug: null,
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=', SLUGS)).toEqual({ slug: null, hasParam: true });
    expect(resolveProjectParam('?altro=1', SLUGS)).toEqual({ slug: null, hasParam: false });
    expect(resolveProjectParam('', SLUGS)).toEqual({ slug: null, hasParam: false });
    expect(resolveProjectParam('?progetto=it-helpdesk', [])).toEqual({
      slug: null,
      hasParam: true,
    });
    expect(resolveProjectParam('?work=rmp', SLUGS, 'work')).toEqual({
      slug: 'rmp',
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=rmp', SLUGS, 'work')).toEqual({
      slug: null,
      hasParam: false,
    });
  });

  it('costruisce e rimuove ?progetto= preservando path, altri parametri e hash', () => {
    const base = 'https://grilloandrea.github.io/my-portfolio/?utm=atlante#projects';

    expect(updateProjectUrl(base, 'it-helpdesk')).toBe(
      'https://grilloandrea.github.io/my-portfolio/?utm=atlante&progetto=it-helpdesk#projects',
    );
    expect(
      updateProjectUrl(
        'https://grilloandrea.github.io/my-portfolio/?progetto=rmp#contatti',
        'it-helpdesk',
      ),
    ).toBe('https://grilloandrea.github.io/my-portfolio/?progetto=it-helpdesk#contatti');
    expect(
      updateProjectUrl(
        'https://grilloandrea.github.io/my-portfolio/?progetto=it-helpdesk&utm=atlante#projects',
        null,
      ),
    ).toBe('https://grilloandrea.github.io/my-portfolio/?utm=atlante#projects');
    expect(
      updateProjectUrl('https://grilloandrea.github.io/my-portfolio/?progetto=rmp', null),
    ).toBe('https://grilloandrea.github.io/my-portfolio/');
    expect(updateProjectUrl('https://example.org/?x=1', 'rmp', 'work')).toBe(
      'https://example.org/?x=1&work=rmp',
    );
  });
});
