# Astrok packages used by Tell

These are npm archives built from [Astrok](https://github.com/f1b0-gh/astrok) commit
`b67e8e9fb800c549a422f75e1ab1995f908858df` with Node 24.22.1 and npm 11.19.1.
They include unreleased changes to the site compiler, browser helpers, deployment inventory
and command queue. The workspace version is still `0.1.0-beta.1`. Use the committed archives
and [lockfile](../package-lock.json) together. Building Tell needs no Astrok checkout.

| Archive | SHA-256 |
|---|---|
| `astrokjs-astro-0.1.0-beta.1.tgz` | `4b744a187296ce0194deaa31aba431977a6c690233de1d3cc929f7326b446616` |
| `astrokjs-okf-0.1.0-beta.1.tgz` | `051ec9b67d7036c1e590fc7ba0d4622bacedac2d15688a4b79b0b979c185ddef` |
| `astrokjs-runtime-0.1.0-beta.1.tgz` | `4db6670bf92393697695f530ce457562c0321c3eae5782b2b6a6bdf3d56366ea` |

Astro and OKF include their MIT and Apache 2.0 licenses. Runtime includes its MIT license
and notice.

## Reproduce or update the archives

1. In a clean Astrok checkout at the desired revision, install with `npm ci` and run
   `npm run verify`. The packed consumer check builds the packages, writes the archives to
   `artifacts/astrok/` and tests a separate installation under `/portal/`.
2. Compare the three files with `sha256sum`. For an update, copy the verified archives here,
   record the revision and hashes above, and update the `file:vendor/` references in
   [package.json](../package.json). If filenames are unchanged, remove the three corresponding
   `node_modules/@astrokjs/…` package entries from the lockfile before regenerating it so npm
   recomputes integrity.
3. From Tell's root run `npm --prefix web install --package-lock-only --ignore-scripts`.
   Review the lockfile and follow the [browser verification instructions](../../README.md#verify-the-rules),
   including `npm --prefix web test` and `npm --prefix web run test:e2e`.
