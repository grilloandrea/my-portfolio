/** Statistiche del diorama mostrate solo nell'HUD di sviluppo (`?debug=1` in `npm run dev`). */
export interface DevHudStats {
  tier: string;
  ceiling: string;
  dpr: number;
  width: number;
  height: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dust: number;
  state: string;
  changes: number;
  contextLost: number;
}

export interface DevHudHandle {
  update(stats: DevHudStats, frameMs: number): void;
  dispose(): void;
}

export interface CreateDevHudOptions {
  readonly doc?: Document;
  readonly win?: Window;
  /** Intervallo minimo (ms) tra due ridisegni del pannello. */
  readonly paintIntervalMs?: number;
}

const STYLE = {
  position: 'fixed',
  left: '10px',
  bottom: '10px',
  zIndex: '9999',
  maxWidth: 'calc(100vw - 20px)',
  padding: '8px 10px',
  color: '#f4efe5',
  background: 'rgba(32, 48, 42, 0.92)',
  borderRadius: '6px',
  font: '12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  whiteSpace: 'pre',
  pointerEvents: 'none',
} as const;

/**
 * HUD di sviluppo: pannello fisso con tier, DPR, draw call, triangoli, frame
 * time e stato contesto. Viene importato dinamicamente solo se
 * `import.meta.env.DEV` e l'URL contiene `?debug=1`, quindi non entra nella
 * build di produzione. Il ridisegno è limitato a `paintIntervalMs` (default 250).
 */
export function createDevHud(options: CreateDevHudOptions = {}): DevHudHandle {
  const doc = options.doc ?? document;
  const win = options.win ?? doc.defaultView ?? window;
  const paintIntervalMs = options.paintIntervalMs ?? 250;
  const panel = doc.createElement('aside');
  panel.dataset.devHud = '';
  panel.setAttribute('aria-hidden', 'true');
  for (const [property, value] of Object.entries(STYLE)) {
    panel.style.setProperty(
      property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      value,
    );
  }
  panel.textContent = 'HUD scena in avvio…';
  doc.body?.append(panel);

  const now = (): number =>
    typeof win.performance?.now === 'function' ? win.performance.now() : Date.now();
  let lastPaint = Number.NEGATIVE_INFINITY;
  let averageMs = 0;
  let lastMs = 0;
  let disposed = false;

  const paint = (stats: DevHudStats): void => {
    const frame = averageMs > 0 ? `${averageMs.toFixed(1)} ms (media)` : '—';
    panel.textContent = [
      `HUD scena #11 · ${stats.tier} (max ${stats.ceiling}) · dpr ${stats.dpr.toFixed(2)} · ${stats.width}×${stats.height}`,
      `frame ${frame} · ultimo ${lastMs.toFixed(1)} ms`,
      `draw ${stats.calls} · tri ${stats.triangles} · polvere ${stats.dust}`,
      `geo ${stats.geometries} · tex ${stats.textures} · prog ${stats.programs}`,
      `stato ${stats.state} · cambi tier ${stats.changes} · contesti persi ${stats.contextLost}`,
    ].join('\n');
    panel.dataset.tier = stats.tier;
    panel.dataset.ceiling = stats.ceiling;
    panel.dataset.dpr = String(stats.dpr);
    panel.dataset.width = String(stats.width);
    panel.dataset.height = String(stats.height);
    panel.dataset.calls = String(stats.calls);
    panel.dataset.triangles = String(stats.triangles);
    panel.dataset.frameMs = averageMs > 0 ? averageMs.toFixed(2) : '0';
    panel.dataset.lastMs = lastMs.toFixed(2);
    panel.dataset.geometries = String(stats.geometries);
    panel.dataset.textures = String(stats.textures);
    panel.dataset.programs = String(stats.programs);
    panel.dataset.dust = String(stats.dust);
    panel.dataset.state = stats.state;
    panel.dataset.changes = String(stats.changes);
    panel.dataset.contextLost = String(stats.contextLost);
  };

  return {
    update(stats: DevHudStats, frameMs: number): void {
      if (disposed) {
        return;
      }
      if (Number.isFinite(frameMs) && frameMs > 0) {
        lastMs = frameMs;
        averageMs = averageMs === 0 ? frameMs : averageMs * 0.88 + frameMs * 0.12;
      }
      const time = now();
      if (time - lastPaint < paintIntervalMs) {
        return;
      }
      lastPaint = time;
      paint(stats);
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      panel.remove();
    },
  };
}
