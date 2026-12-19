# Astrok packages used by Tell

Tell pins seven npm archives from [Astrok 0.1.0-beta.2](https://github.com/f1b0-gh/astrok/tree/f8a0097bfbfaa14292816ca05fe317f3682405ab).
They were built with Node 24.22.1 and npm 11.19.1. Tell supplies its own styles and omits the theme package.
Use the committed archives and [lockfile](../package-lock.json) together. Building Tell needs no
Astrok checkout. Changing a package invalidates the [practice receipt](../../docs/executable-lessons.md).

| Archive | SHA-256 |
|---|---|
| `astrokjs-astro-0.1.0-beta.2.tgz` | `eb219ef1973af8e16a66c5d4e12660908b728b0ba9c25bee55dc99bfa6ed88e5` |
| `astrokjs-okf-0.1.0-beta.2.tgz` | `650a72ddc03c4bd9b867fb8c80295ef515ef0a2c6efef23dfc9dfaa44378e6a0` |
| `astrokjs-pwa-0.1.0-beta.2.tgz` | `92173070dad636d9556f6ba1b4cc6c8195eb570a31b3207eef5fba8f4ad27fc1` |
| `astrokjs-runtime-0.1.0-beta.2.tgz` | `a350823c9d22a11f9b072560cc1dd099dcdcc645b91066f1e37e7764b2e2a3f2` |
| `astrokjs-syntax-0.1.0-beta.2.tgz` | `376a2a47e2e9b12a42250b3dfa0b48b580edb19a175ab09d729a9f909a57eab8` |
| `astrokjs-testing-0.1.0-beta.2.tgz` | `64bccfe0fecd59f464e508d0bd1e578a84e5a5782cbc664a97710c432abba237` |
| `astrokjs-worker-0.1.0-beta.2.tgz` | `d2b63010e6e389d346e56a6ff9497b28fd95dfa8a9ee6fa866f815dfb7c73bab` |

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
