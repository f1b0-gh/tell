import { offlineGuide } from './src/offline.mjs';
import { defineConfig } from 'astro/config';
import { okfIntegration } from '@astrokjs/astro';
import { solidIntegration } from '@astrokjs/astro/solid';
import { review } from './src/publication.mjs';

export default defineConfig({
  output: 'static',
  publicDir: '.generated/public',
  trailingSlash: 'always',
  integrations: [
    solidIntegration(),
    okfIntegration({
      presentation: 'plain',
      strictLinks: true,
      policy: review,
      search: true,
      deployment: true,
    }),
    offlineGuide(),
  ],
});
