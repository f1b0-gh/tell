# Tell

[Play solo](https://f1b0-gh.github.io/tell/) · [Start a new day](https://f1b0-gh.github.io/tell/solo/#example=play) · [Field guide](https://f1b0-gh.github.io/tell/guide/)

Pine End is in danger. The gate register could clear Marta of arson. You have one order left before the courier leaves. **Do you protect the village or check her alibi?**

Tell is a strategy game about when evidence is worth the cost of collecting it. You have twelve hours to defend five villages. At dusk, you can reach the right verdict and still lack the evidence to defend it.

[Architecture](ARCHITECTURE.md)

## Try both orders

Your first solo visit opens [One order left](https://f1b0-gh.github.io/tell/solo/#example=last-order). Preview the barrier at Pine End (E2) and the register at North Gate (D2). Previews are free. Confirm one order, then choose **Hand over until the vote**. The relief watch fights the fires. You choose which sources to cite and what to tell the council.

Choose **Try another order** and give the same verdict with the other evidence. **Compare both endings** shows what happened to Pine End and whether the council could defend your verdict.

## What Tell demonstrates

Tell showcases other [f1b0-gh projects](https://github.com/f1b0-gh) through decisions you can replay. Open [How Tell works](https://f1b0-gh.github.io/tell/solo/#how-it-works) to see how libara estimates the value of checking the register.

- **Replay a decision.** Branches keep the [same opening and seed](web/src/game/starts.json). [Astrok Semantic](docs/layers.md#compare-two-solo-councils) compares the two endings so you can see which witnesses gained or lost support.
- **Check the rules.** [Atka examples](docs/executable-lessons.md) compare the native Rust engine with its WebAssembly build in the browser. [Lean proofs](docs/formal-v2.md#direct-rust-proofs) establish when the evidence supports each verdict.

## Where to play

**GitHub Pages** serves static files. Solo play and the guide work offline once saved. Games stay in your browser. Co-op, campaigns and investigator access need a [local room server](docs/running.md#what-github-pages-can-run).

[How to play](docs/play.md) · [How it works](docs/layers.md) · [All documentation](docs/README.md)

## License

Tell is licensed under the [Apache License, Version 2.0](LICENSE). See the [vendor notes](vendor/README.md) for the source and revision of the bundled libara dependency.
