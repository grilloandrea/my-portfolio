import { describe, expect, it } from 'vitest';
import { resolveProjectParam, updateProjectUrl } from '@/ui/projectDialog';

const SLUGS = ['taccuino-di-viaggio', 'scaletta', 'trame'];

describe('deep link progetti', () => {
  it('legge solo slug di progetto noti da ?progetto=', () => {
    expect(resolveProjectParam('?progetto=scaletta', SLUGS)).toEqual({
      slug: 'scaletta',
      hasParam: true,
    });
    expect(resolveProjectParam('progetto=trame', SLUGS)).toEqual({
      slug: 'trame',
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=inesistente', SLUGS)).toEqual({
      slug: null,
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=', SLUGS)).toEqual({ slug: null, hasParam: true });
    expect(resolveProjectParam('?altro=1', SLUGS)).toEqual({ slug: null, hasParam: false });
    expect(resolveProjectParam('', SLUGS)).toEqual({ slug: null, hasParam: false });
    expect(resolveProjectParam('?progetto=scaletta', [])).toEqual({ slug: null, hasParam: true });
    expect(resolveProjectParam('?work=trame', SLUGS, 'work')).toEqual({
      slug: 'trame',
      hasParam: true,
    });
    expect(resolveProjectParam('?progetto=trame', SLUGS, 'work')).toEqual({
      slug: null,
      hasParam: false,
    });
  });

  it('costruisce e rimuove ?progetto= preservando path, altri parametri e hash', () => {
    const base = 'https://grilloandrea.github.io/my-portfolio/?utm=atlante#projects';

    expect(updateProjectUrl(base, 'scaletta')).toBe(
      'https://grilloandrea.github.io/my-portfolio/?utm=atlante&progetto=scaletta#projects',
    );
    expect(
      updateProjectUrl(
        'https://grilloandrea.github.io/my-portfolio/?progetto=trame#contatti',
        'scaletta',
      ),
    ).toBe('https://grilloandrea.github.io/my-portfolio/?progetto=scaletta#contatti');
    expect(
      updateProjectUrl(
        'https://grilloandrea.github.io/my-portfolio/?progetto=scaletta&utm=atlante#projects',
        null,
      ),
    ).toBe('https://grilloandrea.github.io/my-portfolio/?utm=atlante#projects');
    expect(
      updateProjectUrl('https://grilloandrea.github.io/my-portfolio/?progetto=trame', null),
    ).toBe('https://grilloandrea.github.io/my-portfolio/');
    expect(updateProjectUrl('https://example.org/?x=1', 'trame', 'work')).toBe(
      'https://example.org/?x=1&work=trame',
    );
  });
});
