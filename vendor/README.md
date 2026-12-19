# Shared libara forecast arithmetic

Tell vendors the Cargo package built from [libara at d682d301](https://github.com/f1b0-gh/libara/tree/d682d301a30e37c852689ff0a6fc6a4682b1ef41). The [Cargo source record](libara/.cargo_vcs_info.json) identifies the commit. The original archive and this revision both declare `0.1.0`. Use the source revision and [file digests](libara.sha256) to distinguish them.

For this revision, `cargo +1.99.1 package --locked --offline` on a clean checkout produced `libara-0.1.0.crate` with SHA-256 `059d1fecad4236752be2b13ad09d1c334adf39f4f583210d105ce4da573e9db0`. The file list covers the whole package after removing the leading directory. Building Tell works without a sibling checkout or access to the archive.

The [workspace](../Cargo.toml) pins the path and exact version, and excludes the upstream package from workspace edits. Only the host depends on it. [Forecasts](../crates/host/src/forecast.rs) use stable largest-remainder rounding for evidence, unrounded weighted loss for the candidate zones, and probability differences for the intervention preview. Rules, observations and journal encoding stay in Tell.

The package now also includes finite belief updates, small games, sequential decisions, effective resistance and optional paired simulation. Tell retains its existing forecasts and tactical policies. Its verification suite exercises the library’s optional simulation feature separately.

Verify the copy and run its own tests from Tell's root.

```sh
uv run --locked python tools/check_libara.py
cargo test --locked --offline --all-features --manifest-path vendor/libara/Cargo.toml
```

To compare source and tests with a local checkout, run `uv run --locked python tools/check_libara.py ../libara`. The comparison skips documentation and normalized manifest metadata. Tell has no dependency on the cyber application.

For an update, verify a newly supplied archive against its upstream digest before extraction into an empty directory. Review the diff, refresh both pins and the file list, run both packages' tests and compare the paired experiments before accepting changes to forecasts. An application linking Tell and libara directly should resolve a single package identity for this dependency.
