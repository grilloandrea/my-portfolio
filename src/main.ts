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

function markSceneFallback(): void {
  const host = document.querySelector<HTMLElement>('[data-scene-host]');
  if (host) {
    host.dataset.sceneState = 'fallback';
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

// Scroll engine, navigazione, barra e motion UI partono subito:
// funzionano anche se WebGL o lo chunk della scena non sono disponibili.
scrollJourney = new ScrollJourney({ stops });
motion = initMotion({ doc: document, win: window });
navigation = initNavigation(scrollJourney);
progress = initScrollProgress(scrollJourney);
enhancements = initEnhancements({ journey: scrollJourney, doc: document, win: window });

afterFirstPaint(() => {
  if (disposed || !scrollJourney) {
    return;
  }
  const scroll = scrollJourney;
  // Three.js e la scena vivono in uno chunk separato, caricato solo ora.
  import('./scene/createJourney.ts')
    .then(({ createJourney }) => {
      if (disposed) {
        return;
      }
      journey = createJourney({ scroll });
    })
    .catch((error: unknown) => {
      markSceneFallback();
      console.warn('[scena] Avvio 3D non riuscito: resta visibile la tavola statica.', error);
    });
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    disposed = true;
    journey?.dispose();
    journey = null;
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
