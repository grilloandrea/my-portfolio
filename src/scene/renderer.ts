import * as THREE from 'three';
import type { QualityProfile } from './quality.ts';

export const SCENE_FOV = 38;
export const SCENE_NEAR = 0.1;
export const SCENE_FAR = 420;
export const TONE_MAPPING_EXPOSURE = 1;

export interface RenderViewport {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
}

/** Richiede il contesto WebGL2 sul canvas senza lanciare eccezioni. */
function acquireContext(
  canvas: HTMLCanvasElement,
  quality: QualityProfile,
): WebGL2RenderingContext | null {
  try {
    return canvas.getContext('webgl2', {
      alpha: false,
      antialias: quality.antialias,
      depth: true,
      stencil: false,
      powerPreference: quality.tier === 'low' ? 'default' : 'high-performance',
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    });
  } catch {
    return null;
  }
}

/**
 * Crea il renderer solo se il canvas ottiene un contesto WebGL2.
 * In caso contrario restituisce `null` senza generare errori in console:
 * il chiamante mantiene la tavola SVG di fallback.
 */
export function createRenderer(
  canvas: HTMLCanvasElement,
  quality: QualityProfile,
): THREE.WebGLRenderer | null {
  const context = acquireContext(canvas, quality);
  if (!context) {
    return null;
  }

  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: quality.antialias,
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    return renderer;
  } catch {
    return null;
  }
}

/** Aggiorna DPR (limitato dal tier), dimensioni del drawing buffer e proiezione camera. */
export function resizeRenderer(
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  maxPixelRatio: number,
): RenderViewport {
  const deviceRatio = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const pixelRatio = Math.min(Math.max(deviceRatio, 1), maxPixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  return { width, height, pixelRatio };
}

/** Libera le risorse GPU; `forceContextLoss` evita contesti orfani dopo HMR. */
export function disposeRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.dispose();
  renderer.forceContextLoss();
}
