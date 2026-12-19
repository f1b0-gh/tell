import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadDeployment, writeDeploymentManifest } from '@astrokjs/astro/deployment';
import { apple } from './game/display.js';

// Run after Astrok's static inventory. Never walk the source tree or cache a live room.
export function offlineGuide() {
  return {
    name: 'tell-offline-guide',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const directory = fileURLToPath(dir);
        const { base, routes } = await loadDeployment(directory);
        const articles = JSON.parse(routes.get(base + 'okf/manifest.json').body).documents;
        const reviewed = new Set(articles.flatMap((doc) => [doc.url, doc.sourceUrl]));
        const icons = [];
        const image =
          '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 56 56"><rect width="56" height="56" fill="#fffbf1"/><g transform="translate(8 10)" color="#2a221c">' +
          apple +
          '</g></svg>';
        for (const size of [192, 512]) {
          const src = 'tell-' + size + '.png';
          await sharp(Buffer.from(image))
            .resize(size)
            .png()
            .toFile(fileURLToPath(new URL(src, dir)));
          icons.push({ src, sizes: size + 'x' + size, type: 'image/png' });
          reviewed.add(base + src);
        }
        const start = base + 'guide/';
        const app = {
          name: 'Tell field guide',
          short_name: 'Tell',
          id: start,
          start_url: start,
          scope: base,
          display: 'standalone',
          theme_color: '#f3eddf',
          background_color: '#fffbf1',
          icons,
        };
        await writeFile(new URL('tell.webmanifest', dir), JSON.stringify(app) + '\n');
        reviewed.add(base + 'tell.webmanifest');
        reviewed.add(base + 'okf/search.json');
        reviewed.add(base + 'okf/manifest.json');
        const { files } = await writeDeploymentManifest(directory, base);
        const entries = files
          .filter(
            (file) =>
              file.routes.some((r) => reviewed.has(r)) ||
              (file.path.startsWith('_astro/') && ['text/javascript', 'text/css'].includes(file.mime)),
          )
          .map(({ routes, sha256 }) => ({ routes, sha256 }));
        const template = await readFile(new URL('./guide-worker.js', import.meta.url), 'utf8');
        const version = createHash('sha256').update(JSON.stringify(entries)).update(template).digest('hex');
        const prelude = 'const catalog = ' + JSON.stringify({ entries, base, version }) + ';\n';
        await writeFile(new URL('guide-worker.js', dir), prelude + template);
        await writeDeploymentManifest(directory, base);
      },
    },
  };
}
