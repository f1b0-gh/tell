# Astrok packages used by Tell

These are npm archives built from [Astrok](https://github.com/f1b0-gh/astrok) commit
`ed7d3853b29c2d2a74bc0d438a84fc323a14287d` with Node 24.22.1 and npm 11.19.1.
They include unreleased changes to the site compiler, browser helpers, deployment inventory,
command queue, mobile controls, worker scheduler, offline installation, source references,
interaction checks and [lo-spec report validation](../../docs/executable-lessons.md).
The workspace version is still `0.1.0-beta.1`. Use the committed archives
and [lockfile](../package-lock.json) together. Building Tell needs no Astrok checkout.

| Archive | SHA-256 |
|---|---|
| `astrokjs-astro-0.1.0-beta.1.tgz` | `f53a9d4682473eb11aedbbea860e291a64c07399facca7186054f17448aa6f9c` |
| `astrokjs-okf-0.1.0-beta.1.tgz` | `68d4af8fc8cdb0f2fa98eff690386be5411645a170e6a579f29284752349a751` |
| `astrokjs-pwa-0.1.0-beta.1.tgz` | `22993a23c1deb97d0b7dfb1c7af55c1845f1bbc79f4184f800046b485853c2f3` |
| `astrokjs-runtime-0.1.0-beta.1.tgz` | `8e9e36f61a38eb7569c5e295bfd2957830da04562afadfa55fc1647dd6f9c9ee` |
| `astrokjs-syntax-0.1.0-beta.1.tgz` | `98b74a21ea93c28bf92823196dcfbe2fd1c1e90639d7a81ae9447be3eb1f3f9d` |
| `astrokjs-testing-0.1.0-beta.1.tgz` | `11227dc31af94fd6d6043138332e35c5dead24a9aee566b8d651b39c59f530c1` |
| `astrokjs-worker-0.1.0-beta.1.tgz` | `64c6e16233ac3fff2573fe664c25c32d06716694f1fa729a4a9083a9defa84f8` |

Astro, OKF, PWA and Syntax include their MIT and Apache 2.0 licenses. Runtime includes its MIT license
and notice. Worker and Testing include their MIT licenses. Install development dependencies for
site builds. The practice page uses Testing at build time to validate the recorded examples.

## Reproduce or update the archives

1. In a clean Astrok checkout at the desired revision, install with `npm ci` and run
   `npm run verify`. The packed consumer check builds the packages, writes the archives to
   `artifacts/astrok/` and tests a separate installation under `/portal/`.
2. Compare the seven files with `sha256sum`. For an update, copy the verified archives here,
   record the revision and hashes above, and update the `file:vendor/` references in
   [package.json](../package.json). If filenames are unchanged, remove the corresponding
   `node_modules/@astrokjs/…` package entries and their nested dependency entries from the lockfile so npm
   recomputes integrity.
3. From Tell's root run `npm --prefix web install --package-lock-only --ignore-scripts`.
   Review the lockfile and follow the [browser verification instructions](../../README.md#verify-the-rules),
   including the mobile and offline suites.
