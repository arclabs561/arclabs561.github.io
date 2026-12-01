# Saltglass Reach

A playable example of the [Anno](https://github.com/arclabs561/anno) recognition library, published at https://arclabs561.github.io/saltglass/. Reader lab input stays in the browser. The port gazetteer uses Anno's LexiconNER with a fictional local registry. The pattern and heuristic readers run Anno's RegexNER and HeuristicNER. Each instrument has a two-position bench test. At the mission desk, the Outfitter also previews the selected tide notice. Local storage keeps equipment and dispatch progress. Edited passages stay in page memory. The lab compares the five readers, groups detected mentions with SimpleCorefResolver, runs heuristic relation extraction and previews pattern-based PII redaction. Redaction exports contain the preview without the original passage.

Serve the repository root with a static HTTP server and open `/saltglass/`. Asset and worker URLs are relative. Browser saves use the key `anno.saltglass.v1` and are scoped to the origin. The generated WebAssembly and JavaScript bindings are checked in so loading the port requires no build service.

To rebuild the reader with Rust and wasm-bindgen-cli 0.2.130:

```sh
rustup target add wasm32-unknown-unknown
cargo build --manifest-path engine/Cargo.toml --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-dir engine/pkg engine/target/wasm32-unknown-unknown/release/saltglass_reader.wasm
```

The upstream Anno source revision is pinned in engine/Cargo.toml. The port landscapes and module illustrations were generated for this demo.

The port text is set in Tinos and Arimo, which are SIL Open Font License 1.1 fonts by the Tinos and Arimo Project Authors. The Latin 400 and 700 WOFF2 subsets in fonts/ come from the npm packages @fontsource/tinos and @fontsource/arimo 5.3.0; their license texts are LICENSE-OFL-Tinos and LICENSE-OFL-Arimo. The crescent moon in the notices is drawn from fonts/noto-emoji-moon.woff2, a one-glyph subset of Noto Emoji (npm package @fontsource/noto-emoji 5.2.5, SIL Open Font License 1.1, license text LICENSE-OFL-Noto-Emoji), so it renders as monochrome text while the character itself is unchanged. The brushed-metal texture chrome/metal.webp is procedural: chrome/make-metal.py regenerates it from seed 1977 with numpy and Pillow.

Fresh pilots start with Harbor Pilot, which keeps registered names first, then non-overlapping pattern matches, then remaining predictions from Anno’s CrfNER. The port uses the hand-tuned CRF configuration with bundled trained weights disabled. The raw CRF remains available separately. The port log’s watch ledger compares the fitted reader with the clerk’s four references to the captain. The reader lab also runs Anno’s brat standoff and CoNLL BIO exporters.

The optional Survey Receiver runs GLiNER-small-v2 through GLiNER.js and ONNX Runtime Web, alongside the fitted Anno WASM reader. Open its Outfitter bench, enter a passage and entity labels, and start the scan. The first scan retrieves 183,403,734 bytes of quantized weights from the pinned onnx-community checkpoint, plus tokenizer and runtime files. Model weights can be cached by the browser. The JSON log includes both readings, the checkpoint revision, requested labels, threshold, model scores and Unicode character offsets. The adapted GLiNER.js browser module comes from npm package gliner 0.0.19 with its distributed license in vendor/gliner-LICENSE.

[Model weight inventory](model-weights.json) records the external survey checkpoint, the two classical tables, and the historical CRF table. The survey worker verifies downloaded and browser-cached weights against the recorded SHA-256 before inference and includes the digest in exported survey logs.

The Tide Comparator in the Outfitter compares the trained Anno CRF and HMM on the same editable dispatch. Its first pull retrieves 963,895 bytes of model tables from the pinned [Anno classical release](https://huggingface.co/arclabs561/anno-classical-ner/tree/d0432ebd218a5e1434f40a2d8903ae207729122a). Each table is size-checked and SHA-256-verified before the worker installs it. The browser can cache the tables for later pulls. The comparison tape aligns exact character ranges and labels. The JSON receipt includes both predictions, timings, table digests and release revision.

The landing description is unmarked. Open **Port Ledger** to see what the same dispatch yields with the register out and in. The ledger shows the detected vessel and its character range. Select **Outfitter** from the ledger to examine and fit the register. Both positions run Harbor Pilot in Anno WASM. The comparison requires no remote model tables and keeps the current fitting.

Choose **Leave** to try the helm near the west berth. Use the arrow keys, or on a touch screen hold the helm buttons, to steer, thrust, and brake. The **Land**, **Chart** and **Abort** orders sit at the lower right of the play field for mouse, touch and screen-reader pilots. Slow inside the landing circle and press **B** or **Land** to redock. **H** lists the helm keys.

Use **Read a Passage** from landing to extract mentions from editable text. In the lab, the **Compare readers** experiment puts readings of the same character range in the same row. Open **Source Passage** to see the whole input.

On the **Dispatch Board**, accept the dispatch, compare the two notices, mark the witness, and file notice 42 with the clerk’s amendment and a registered vessel reading. Filing loads the mail aboard the Shearwater and saves the source, machine spans, equipment and amendment in browser storage. The course chart shows both routes and the filed sounding. Plot a course and pilot past the marked buoy. **C** or **Chart** pauses the flight while you check your position. Slow inside the Low Bell landing circle and press **B** or **Land** to berth. Export the receipt at the quay or fly back past the west buoy and export it from the Dispatch Board at Saltglass. If an older save has no filed reading, its export identifies the evidence as unrecorded.
