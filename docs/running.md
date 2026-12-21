# Run Tell locally

[Play solo on GitHub Pages](https://f1b0-gh.github.io/tell/) without installing anything. For a shared watch, run Tell on your machine. Run the commands below from the repository root.

## What GitHub Pages can run

GitHub Pages serves static files. In the [hosted game](https://f1b0-gh.github.io/tell/), a browser worker runs the Rust engine compiled to WebAssembly. The field guide, search, exercises, Journal, replay, branching and council comparisons work there. Choose **Save guide and solo offline** in the [guide](https://f1b0-gh.github.io/tell/guide/) before disconnecting.

Pages cannot run the room API or store a shared game database. Use the local server for co-op, campaigns and investigator access. **How Tell works** can replay its recorded test room on Pages. Running a new test room requires the [local demo](demonstrator.md#how-tell-works).

The hosted game and your local server have separate saves. Each solo game belongs to a browser profile, site and path prefix. Opening another browser or changing the server port gives you a different store. Reconnecting does not sync saves. Clearing site data or browser storage eviction can erase them.

## Play in the browser

Use Node 26 LTS with npm, [uv](https://docs.astral.sh/uv/) for the room API and [rustup](https://rustup.rs/) for Rust. From the repository root, install the locked packages and build the Astrok frontend once. Rebuild after changing the engine, packs, game interface or field guide.

If you use nvm, run `nvm install` once from the repository root. In each new shell,
run `nvm use` before building or testing. If your shell cannot find nvm, load it first
with `. "${NVM_DIR:-$HOME/.nvm}/nvm.sh"`. Check that `node --version` starts with `v26.`.

```sh
npm ci --prefix web --ignore-scripts
rustup target add wasm32-wasip1
npm --prefix web run build
npm --prefix web start
```

On subsequent runs use `npm --prefix web start`. This starts the frontend and launches the local API through uv. The first launch installs [Python dependencies](../uv.lock) and builds the engine with the [pinned Rust compiler](../rust-toolchain.toml). Use `npm --prefix web start -- --port 8860` for another port.

Open [the live watch](http://127.0.0.1:8859/) or [solo play](http://127.0.0.1:8859/solo/) on the port printed by the server. Follow the [playing guide](play.md) for your first hour.

## Rooms and access

- **Experiments → Campaign** follows the same hidden threat and crew fatigue for up to three days. Daily results withhold the answer until defeat or the final ballot.
- **Experiments → Local co-op** gives two seats the same public board. Open a second tab on the same machine and join with the invitation. Seats take turns after each command.

After you switch apps, Tell checks the seat with the host. A changed revision or revoked grant clears the pending order. If a reply is lost, keep the tab open and select **Retry**. Tell resends the original request with its original revision and ID so the host can return a saved receipt. Reloading the tab discards that pending request and loads the saved seat.

For optional delegation, launch with `npm --prefix web start -- --pdp`. In Solo, open **Agent → Grant investigator access**. A [local investigator](agent.md#delegate-investigations) can read the board during hours 3–5 and spend up to two orders on investigations. You keep the ballot. Only this optional worker needs Git read access to the private `f1b0-gh/lo-commons` repository to fetch `lo-pdp` on first build.

The server binds to loopback. Reloading the tab recovers the seat. The private SQLite store lives in `.tell/` and seat tokens are in tab session storage. Treat both as private. This pilot has no public matchmaking or ranking.

## Build and deployment

The [web project](../web/package.json) installs seven Astrok packages at `0.2.0-beta.1` and [@astrokjs/semantic](https://www.npmjs.com/package/@astrokjs/semantic/v/0.1.0-beta.1) at `0.1.0-beta.1` directly from npm. The first build also needs GitHub access. Cargo builds the [matching comparison engine](https://github.com/f1b0-gh/astrok/tree/semantic-v0.1.0-beta.1/crates/astrok-semantic) from its pinned revision into Tell’s local target directory. The [lockfile](../web/package-lock.json) pins their registry URLs and integrity checksums. Install development dependencies too. The guide checks practice evidence at build time with `@astrokjs/testing`.

The same Rust engine runs on the room server and in the offline solo game. The interface and guide use Astro and Solid 2. See [how the layers fit together](layers.md#browser-and-field-guide).

For a path prefix, build with `npm --prefix web run build -- --base /training/` and open the address printed at startup. The room API stays at `/api`. Run the usual build again to restore the default paths.

The [Pages workflow](../.github/workflows/pages.yml) publishes only `web/dist` from `main`. It builds the game under the project prefix and tests it on a file server without a room API. To repeat this after installing the dependencies above, use Chrome or set `CHROME` to a Chromium executable.

```sh
PUBLIC_TELL_SOLO_ONLY=1 npm --prefix web run build -- --base /tell/
(cd web && node --test tests/pages.mjs)
```

The static edition opens the solo watch at both the site root and `solo/`. It caches both routes and fetches directory URLs with their trailing slashes so installation needs no redirects. The regular edition keeps its home page online for live rooms. Run `npm --prefix web run build` again before starting the room server.
