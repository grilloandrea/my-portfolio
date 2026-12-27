import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import 'lenis/dist/lenis.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/motion.css';
import { stops } from './content/journey.ts';
import type { JourneyHandle } from './scene/createJourney.ts';
import { readQualitySignals } from './scene/quality.ts';
import { ScrollJourney } from './scroll/ScrollJourney.ts';
import { initEnhancements, type EnhancementsHandle } from './ui/enhance.ts';
import { initMotion, type MotionHandle } from './ui/motion.ts';
import { initNavigation, type NavigationHandle } from './ui/navigation.ts';
import { initScrollProgress, type ScrollProgressHandle } from './ui/progress.ts';

document.documentElement.dataset.ready = 'true';

let journey: JourneyHandle | null = null;
let navigation: NavigationHandle | null = null;
let progress: ScrollProgressHandle | null = null;
let enhancements: EnhancementsHandle | null = null;
let motion: MotionHandle | null = null;
let scrollJourney: ScrollJourney | null = null;
let disposed = false;
let sceneStarted = false;
let loadButton: HTMLButtonElement | null = null;
let loadButtonCleanup: (() => void) | null = null;

const sceneHost = document.querySelector<HTMLElement>('[data-scene-host]');
const saveDataRequested = readQualitySignals().saveData;

function markSceneFallback(): void {
  if (sceneHost) {
    sceneHost.dataset.sceneState = 'fallback';
  }
}

/** Esegue il task dopo il primo paint (doppio rAF) e in un momento di idle. */
function afterFirstPaint(task: () => void): void {
  const schedule = (): void => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => task(), { timeout: 900 });
    } else {
      window.setTimeout(task, 80);
    }
  };

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(schedule);
  });
}

function showRetryLabel(): void {
  const label = loadButton?.querySelector('span');
  if (label) {
    label.textContent = 'Riprova la scena 3D';
  }
}

/**
 * Carica il chunk della scena (Three.js) su richiesta o dopo il primo paint.
 * `ignoreSaveData` è true solo quando l'utente preme il pulsante esplicito:
 * in quel caso il consenso supera il risparmio dati nella scelta del tier.
 */
function startScene(options: { readonly ignoreSaveData?: boolean } = {}): void {
  if (disposed || sceneStarted || !scrollJourney) {
    return;
  }
  sceneStarted = true;
  if (sceneHost) {
    sceneHost.dataset.sceneState = 'loading';
  }
  if (loadButton) {
    loadButton.hidden = true;
  }
  const scroll = scrollJourney;
  import('./scene/createJourney.ts')
    .then(({ createJourney }) => {
      if (disposed) {
        return;
      }
      journey = createJourney({
        scroll,
        ignoreSaveData: options.ignoreSaveData === true,
      });
    })
    .catch((error: unknown) => {
      sceneStarted = false;
      markSceneFallback();
      // Con Save-Data il pulsante resta disponibile per un nuovo tentativo.
      if (loadButton && saveDataRequested) {
        showRetryLabel();
        loadButton.hidden = false;
      }
      console.warn('[scena] Avvio 3D non riuscito: resta visibile la tavola statica.', error);
    });
}

/** Save-Data: si parte dalla Tavola 01 e il 3D si carica solo su azione esplicita. */
function setupSaveDataGate(): boolean {
  if (!saveDataRequested) {
    return false;
  }
  if (sceneHost) {
    sceneHost.dataset.sceneState = 'static';
  }
  const button = document.querySelector<HTMLButtonElement>('[data-scene-load]');
  if (!button) {
    return true;
  }
  loadButton = button;
  button.hidden = false;
  const onClick = (): void => {
    startScene({ ignoreSaveData: true });
  };
  button.addEventListener('click', onClick);
  loadButtonCleanup = () => {
    button.removeEventListener('click', onClick);
  };
  return true;
}

// Scroll engine, navigazione, barra e motion UI partono subito:
// funzionano anche se WebGL o lo chunk della scena non sono disponibili.
scrollJourney = new ScrollJourney({ stops });
motion = initMotion({ doc: document, win: window });
navigation = initNavigation(scrollJourney);
progress = initScrollProgress(scrollJourney);
enhancements = initEnhancements({ journey: scrollJourney, doc: document, win: window });

// La scena 3D è progressiva: il caricamento automatico parte a pagina caricata
// (`load`) e dopo il primo paint, per non competere con font, CSS e prima
// pittura (LCP/TBT). Fino ad allora resta visibile la Tavola 01.
if (!setupSaveDataGate()) {
  const scheduleScene = (): void => {
    afterFirstPaint(() => {
      startScene();
    });
  };
  if (document.readyState === 'complete') {
    scheduleScene();
  } else {
    window.addEventListener('load', scheduleScene, { once: true });
  }
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposed = true;
    journey?.dispose();
    journey = null;
    loadButtonCleanup?.();
    loadButtonCleanup = null;
    loadButton = null;
    navigation?.dispose();
    navigation = null;
    progress?.dispose();
    progress = null;
    enhancements?.dispose();
    enhancements = null;
    motion?.dispose();
    motion = null;
    scrollJourney?.dispose();
    scrollJourney = null;
  });
}
