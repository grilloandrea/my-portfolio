import { fileURLToPath, URL } from 'node:url';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { content } from './src/content/index.ts';
import { injectPortfolioHtml } from './src/ui/renderStatic.ts';

function normalizeBase(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (trimmed === '' || trimmed === '/') {
    return '/';
  }
  if (trimmed === '.' || trimmed === './') {
    return './';
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
}

function portfolioPrerender(base: string): Plugin {
  return {
    name: 'portfolio-prerender',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return injectPortfolioHtml(html, content, { base });
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const base = normalizeBase(env.VITE_BASE);

  return {
    base,
    plugins: [portfolioPrerender(base)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      // La scena (Three.js + mondo) è lazy; Three resta in un chunk vendor separato e cacheabile.
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'three',
                test: /node_modules[\\/]three[\\/]/,
              },
            ],
          },
        },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    },
  };
});
