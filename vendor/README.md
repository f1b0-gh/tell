# Shared libara forecast arithmetic

Tell consumes the unpublished `libara` 0.1.0 package from the standalone `../libara` project. The upstream archive `runs/libara-0.1.0/libara-0.1.0.crate` has SHA-256 `77004dd59cfa857dcb5320c8b0bd7f563c645ac95d962ea202f3cce1fb1ae06d`. The [file list](libara.sha256) covers the contents extracted with one leading directory removed. The archive and sibling checkout are unnecessary at build time. The archived README predates the repository split. Its historical paths are preserved as part of the upstream package.

The [workspace](../Cargo.toml) pins the path and exact version, and excludes the upstream package from workspace edits. Only the host depends on it. [Forecasts](../crates/host/src/forecast.rs) use stable largest-remainder rounding for evidence, unrounded weighted loss for the candidate zones, and probability differences for the intervention preview. Rules, observations and journal encoding stay in Tell.

Verify the copy and run its own tests from Tell's root.

```sh
uv run --locked python tools/check_libara.py
cargo test --locked --offline --manifest-path vendor/libara/Cargo.toml
```

To compare source and tests with a local checkout, run `uv run --locked python tools/check_libara.py ../libara`. The comparison skips documentation and normalized manifest metadata. Tell has no dependency on the cyber application.

For an update, verify a newly supplied archive against its upstream digest before extraction into an empty directory. Review the diff, refresh both pins and the file list, run both packages' tests and compare the paired experiments before accepting changes to forecasts. An application linking Tell and libara directly should resolve a single package identity for this dependency.
