import { describe, expect, it } from 'vitest';
import { APP_NAME, BOOTSTRAP_MESSAGE } from '@/shared/bootstrap';

describe('bootstrap', () => {
  it('espone un nome applicazione non vuoto', () => {
    expect(APP_NAME.trim().length).toBeGreaterThan(0);
  });

  it('espone il messaggio italiano della pagina iniziale', () => {
    expect(BOOTSTRAP_MESSAGE).toContain('Ambiente pronto');
  });
});
