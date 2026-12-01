# Saltglass Reach

A playable example of the [Anno](https://github.com/arclabs561/anno) recognition library, published at https://arclabs561.github.io/saltglass/. Reader lab input stays in the browser. The port gazetteer uses Anno's LexiconNER with a fictional local registry. The pattern and heuristic readers run Anno's RegexNER and HeuristicNER. Each instrument has a two-position bench test. At the mission desk, the Outfitter also previews the selected tide notice. Local storage keeps equipment and dispatch progress. Edited passages stay in page memory. The lab compares the five readers, groups detected mentions with SimpleCorefResolver, runs heuristic relation extraction and previews pattern-based PII redaction. Redaction exports contain the preview without the original passage.

Serve the repository root with a static HTTP server and open `/saltglass/`. Asset and worker URLs are relative. Browser saves use the key `anno.saltglass.v1` and are scoped to the origin. The generated WebAssembly and JavaScript bindings are checked in so loading the port requires no build service.

To rebuild the reader with Rust and wasm-bindgen-cli 0.2.130:

```sh
rustup target add wasm32-unknown-unknown
cargo build --manifest-path engine/Cargo.toml --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-dir engine/pkg engine/target/wasm32-unknown-unknown/release/saltglass_reader.wasm
```

The survey receiver is a separate module, built single-threaded with SIMD128:

```sh
RUSTFLAGS='-C target-feature=+simd128 --cfg getrandom_backend="wasm_js"' cargo build --manifest-path engine/survey/Cargo.toml --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --remove-name-section --remove-producers-section --out-dir engine/survey-pkg engine/survey/target/wasm32-unknown-unknown/release/saltglass_survey.wasm
```

The upstream Anno source revision (74f5898) is pinned in both Cargo.toml files. The port landscapes and module illustrations were generated for this demo.

The port text is set in Tinos and Arimo, which are SIL Open Font License 1.1 fonts by the Tinos and Arimo Project Authors. The Latin 400 and 700 WOFF2 subsets in fonts/ come from the npm packages @fontsource/tinos and @fontsource/arimo 5.3.0; their license texts are LICENSE-OFL-Tinos and LICENSE-OFL-Arimo. The crescent moon in the notices is drawn from fonts/noto-emoji-moon.woff2, a one-glyph subset of Noto Emoji (npm package @fontsource/noto-emoji 5.2.5, SIL Open Font License 1.1, license text LICENSE-OFL-Noto-Emoji), so it renders as monochrome text while the character itself is unchanged. The brushed-metal texture chrome/metal.webp is procedural: chrome/make-metal.py regenerates it from seed 1977 with numpy and Pillow.

Fresh pilots start with Harbor Pilot, an Anno StackedNER that keeps registered names first and then non-overlapping pattern matches. The Context Drum is Anno’s CrfNER with the trained English WikiANN table from the classical release below; the table is fetched, size-checked and SHA-256-verified when the drum is fitted or benched, then installed in the page’s reader and in the lab worker. It often carries a following word or full stop into a name. The port log’s watch ledger lists the captain’s names and, with a Watch Officer aboard, the third-person pronouns Anno’s mention detector proposes and the rule-based resolver links (a pronoun whose gender disagrees with its chain stays unsettled). With the Etching Pen, the Registry Warrant and the Vessel Register, the player can etch further hull names into the register (saved under `etched`, up to 32); every reader that uses the register reads them. The Sounding Line scores the fitted reader on notice 42 against the clerk’s five marks with a small exact-match scorer in the site engine, because Anno’s evaluation crate does not build for the browser yet. The reader lab also runs Anno’s brat standoff and CoNLL BIO exporters.

The optional Survey Receiver runs Anno’s GLiNERBiCandle with knowledgator/gliner-bi-edge-v2.0 and the sentence-transformers/all-MiniLM-L6-v2 label tokenizer (both Apache-2.0) in its own WebAssembly module (engine/survey-pkg, single-threaded, SIMD128) inside the lab worker. Before the first survey the player is shown the size and agrees to the download; browsers that report less than 2 GB of device memory are turned away. The worker then fetches a 121,626,280-byte F16 safetensors copy of the checkpoint (arclabs561/gliner-bi-edge-v2.0-f16) and 4 MB of configuration and tokenizers from the pinned Hugging Face revisions, checks each against its recorded size and SHA-256, and caches the weights. The F16 file was made from the upstream F32 PyTorch checkpoint with survey-weights.js, which can still do the same conversion in the worker if the record points at the upstream file. The listening words are encoded once by the label encoder and reused for every passage until they change. The JSON log includes both readings, the revisions and digests, requested labels, threshold, model scores, timings and Unicode character offsets.

[Model weight inventory](model-weights.json) records the survey checkpoint files and the converted copy, the two classical tables, and the historical CRF table. The survey worker verifies downloaded and browser-cached files against the recorded SHA-256 before use and includes the digests in exported survey logs.

The Tide Comparator in the Outfitter compares the trained Anno CRF and HMM on the same editable dispatch. Its first pull retrieves 963,895 bytes of model tables from the pinned [Anno classical release](https://huggingface.co/arclabs561/anno-classical-ner/tree/d0432ebd218a5e1434f40a2d8903ae207729122a). Each table is size-checked and SHA-256-verified before the worker installs it. The browser can cache the tables for later pulls. The comparison tape aligns exact character ranges and labels. The JSON receipt includes both predictions, timings, table digests and release revision.

The landing description is unmarked. Open **Port Ledger** to see what the same dispatch yields with the register out and in. The ledger shows the detected vessel and its character range. Select **Outfitter** from the ledger to examine and fit the register. Both positions run Harbor Pilot in Anno WASM. The comparison requires no remote model tables and keeps the current fitting.

Choose **Leave** to try the helm near the west berth. Use the arrow keys, or on a touch screen hold the helm buttons, to steer, thrust, and brake. The **Land**, **Chart** and **Abort** orders sit at the lower right of the play field for mouse, touch and screen-reader pilots. Slow inside the landing circle and press **B** or **Land** to redock. **H** lists the helm keys.

Use **Read a Passage** from landing to extract mentions from editable text. In the lab, the **Compare readers** experiment puts readings of the same character range in the same row. Open **Source Passage** to see the whole input.

On the **Dispatch Board**, accept the dispatch, compare the two notices, mark the witness, and file notice 42 with the clerk’s amendment and a registered vessel reading. Filing loads the mail aboard the Shearwater and saves the source, machine spans, equipment and amendment in browser storage. The course chart shows both routes and the filed sounding. Plot a course and pilot past the marked buoy. **C** or **Chart** pauses the flight while you check your position. Slow inside the Low Bell landing circle and press **B** or **Land** to berth. Export the receipt at the quay or fly back past the west buoy and export it from the Dispatch Board at Saltglass. If an older save has no filed reading, its export identifies the evidence as unrecorded.
