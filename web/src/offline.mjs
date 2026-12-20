import { execFile } from 'node:child_process';
import { copyFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { writePwa } from '@astrokjs/pwa';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadDeployment, writeDeploymentManifest } from '@astrokjs/astro/deployment';
import { apple } from './game/display.js';

// The npm reader ships without an engine. Build the matching release CLI for
// the same WASI host as table.wasm. Cargo keeps the installation local to Tell.
const semanticRevision = '48a9c9349e4f7b169e3b86e37390bdb9eeb7f3b1';
async function buildSemantic(dir) {
  const cwd = process.env.TELL_ROOT || resolve('..');
  const root = resolve(cwd, 'target/semantic');
  await promisify(execFile)('cargo', [
    'install', '--git', 'https://github.com/f1b0-gh/astrok.git', '--rev', semanticRevision,
    '--locked', '--target', 'wasm32-wasip1', '--root', root,
    '--target-dir', resolve(cwd, 'target/semantic-build'),
    '--bin', 'astrok-semantic', 'astrok-semantic',
  ], { cwd });
  await copyFile(resolve(root, 'bin/astrok-semantic.wasm'), new URL('semantic.wasm', dir));
}

// Run after Astrok's static inventory. Never walk the source tree or cache a live room.
export function offlinePlay() {
  return {
    name: 'tell-offline-play',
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
          icons.push({ src: base + src, sizes: size + 'x' + size, type: 'image/png' });
        }
        // Compile the same request processor that runs behind the native room API.
        const { stdout } = await promisify(execFile)(
          'cargo',
          [
            'rustc',
            '--release',
            '--locked',
            '--target',
            'wasm32-wasip1',
            '-p',
            'tell-host',
            '--bin',
            'table',
            '--message-format=json-render-diagnostics',
            '--',
            '-C',
            'link-arg=--max-memory=67108864',
            '-C',
            'strip=symbols',
          ],
          { cwd: process.env.TELL_ROOT || resolve('..') },
        );
        const wasm = stdout
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
          .find((record) => record.target?.name === 'table' && record.executable);
        if (!wasm) throw Error('Missing Tell WebAssembly engine');
        await copyFile(wasm.executable, new URL('table.wasm', dir));
        await buildSemantic(dir);
        for (const path of ['solo/', 'offline/', 'okf/search.json', 'okf/manifest.json', 'table.wasm', 'semantic.wasm'])
          reviewed.add(base + path);
        await writeDeploymentManifest(directory, base);
        await writePwa(directory, {
          namespace: 'tell-guide',
          manifestFile: 'tell.webmanifest',
          workerFile: 'guide-worker.js',
          name: 'Tell',
          shortName: 'Tell',
          start: base + 'guide/',
          offlinePage: base + 'offline/',
          themeColor: '#f3eddf',
          backgroundColor: '#fffbf1',
          icons,
          include: (file) =>
            file.routes.some((r) => reviewed.has(r)) ||
            (file.path.startsWith('_astro/') && ['text/javascript', 'text/css'].includes(file.mime)),
        });
      },
    },
  };
}
