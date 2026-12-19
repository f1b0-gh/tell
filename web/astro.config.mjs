import { defineConfig } from 'astro/config';
import { okfIntegration } from '@astrokjs/astro';
import { solidIntegration } from '@astrokjs/astro/solid';

export default defineConfig({
  output: 'static',
  publicDir: '.generated/public',
  trailingSlash: 'always',
  integrations: [solidIntegration(), okfIntegration({ presentation: 'plain', strictLinks: true })],
});
