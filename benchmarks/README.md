# Clone-alert performance measurements

## Oxc tokenizer experiment

The experimental adapter uses `oxc_parser` 0.163.0 with token collection enabled.
It converts byte offsets to UTF-16, projects tokens into the existing CPD format,
and preserves PMD-style template atoms and the TypeScript scanner's splitting of
greater-than operators. It falls back to the existing scanner on parser errors
and regex cases where Oxc's parser and the current scanner may disagree.
This experiment covers only the default tokenization mode for `.ts` files.

| Corpus | Files | Tokens | TypeScript fallbacks | Tokenization, TypeScript → Oxc | Full CLI, TypeScript → Oxc |
| --- | ---: | ---: | ---: | ---: | ---: |
| NestJS | 1,673 | 619,368 | 0 | 184.24 → 75.95 ms (2.43×) | 512.53 → 395.91 ms (1.29×) |
| Angular Components | 2,335 | 2,091,892 | 0 | 440.70 → 230.09 ms (1.92×) | 1,006.31 → 793.52 ms (1.27×) |
| Playwright | 1,258 | 3,396,656 | 5 | 566.26 → 320.03 ms (1.77×) | 1,412.94 → 1,185.77 ms (1.19×) |
| Next.js | 4,874 | 4,934,423 | 7 | 777.68 → 437.36 ms (1.78×) | 3,261.60 → 2,841.43 ms (1.15×) |
| Nx | 4,358 | 13,666,185 | 3 | 1,356.05 → 754.86 ms (1.80×) | 4,779.16 → 4,004.97 ms (1.19×) |

Token text, order, and start and end coordinates matched for all 24,708,524
tokens across 14,498 files. Oxc handled 14,483 files. The adapter fell back on
14 regex cases and one fatal parse. The five `ai` reports matched byte-for-byte,
including the November reference hashes.

The measurements use medians of five alternating runs in fresh processes
after one warm-up per tokenizer. Tokenization includes the native call, offset
conversion, CPD token construction, and any fallback. Both CLIs used the
standard match engine at `50de374`, a 50-token minimum, and gitignore filtering
disabled. Apple M1, macOS 26.5.2 arm64, Node 25.9.0, Rust 1.100.1, and
TypeScript 7.1.0-beta. [Raw samples, token counts, and report hashes](oxc-tokenizer/results-2026-12-17.json)

On macOS, with Rust, Cargo, Clang, and the headers from the installed Node.js,
run the following from the repository root.

```sh
pnpm run build
cargo build --release --locked --manifest-path benchmarks/oxc-tokenizer/Cargo.toml \
  --target-dir bench/oxc-tokenizer-build
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  benchmarks/oxc-tokenizer/bridge.c \
  bench/oxc-tokenizer-build/release/libclone_alert_oxc_tokenizer.a \
  -o bench/oxc-tokenizer-build/oxc-tokenizer.node
node benchmarks/oxc-tokenizer/parity.cjs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
node benchmarks/oxc-tokenizer/benchmark.cjs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

## Rust match engine experiment

The experimental CLI uses the TypeScript tokenizer and token store. It passes
the token ID column to Rust by reference through Node-API. Rust hashes token
windows, groups marks, collects matches, and sorts the results. The bridge
returns the match lengths and token indices to the existing JavaScript reporter.

Measured on 2026-12-17 on Apple M1, macOS 26.5.2 arm64, Node 25.9.0, and
Rust 1.100.1 (`opt-level=3`). The TypeScript baseline was `00353b4` with
TypeScript 7.1.0-beta. [Raw samples and hashes](rust-core/results-2026-12-17.json)

| Corpus | CLI TypeScript → Rust | CLI speedup | Match engine TypeScript → Rust | Engine speedup |
| --- | ---: | ---: | ---: | ---: |
| NestJS | 423 → 382 ms | 1.11× | 27 → 7 ms | 3.86× |
| Angular Components | 830 → 767 ms | 1.08× | 72 → 28 ms | 2.57× |
| Playwright | 1,334 → 1,111 ms | 1.20× | 273 → 104 ms | 2.63× |
| Next.js | 2,964 → 2,619 ms | 1.13× | 639 → 286 ms | 2.23× |
| Nx | 4,123 → 3,076 ms | 1.34× | 1,458 → 587 ms | 2.48× |

Both timings are medians of five alternating runs after one warm-up per engine
and corpus. The CLI times fresh processes and includes file discovery, tokenization,
and writing the `ai` report. The engine timing reuses the same in-memory tokens
and includes the native call and JavaScript match construction. The engine runner
collects garbage before each timed run. Both benchmarks use only `.ts` files,
a 50-token minimum, and disable gitignore filtering.

All five CLI reports matched byte-for-byte, and both engines returned the same
ordered match indices in the kernel benchmark.

Build and compare on macOS with Rust, Clang, and the headers for the installed
Node.js binary.

```sh
pnpm run build
mkdir -p bench/rust-core-build
rustc --edition=2024 --crate-type staticlib -C opt-level=3 -C panic=abort \
  benchmarks/rust-core/core.rs -o bench/rust-core-build/libclone_alert_rust.a
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  benchmarks/rust-core/bridge.c bench/rust-core-build/libclone_alert_rust.a \
  -o bench/rust-core-build/rust-core.node
node scripts/benchmark-ts-versions.mjs dist/cli.js benchmarks/rust-core/cli.cjs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
node --expose-gc benchmarks/rust-core/kernel.cjs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

## Faster hash grouping and token positions

The optimized CLI sorts hashes and token indices together in three radix passes, reuses the current line when mapping token offsets, and skips path conversion on POSIX. Both builds used TypeScript 7.1.0-beta. The baseline was `19ec84d`.

Measured on Apple M1, macOS 26.5.2 arm64, Node 25.9.0. [Benchmark script](../scripts/benchmark-ts-versions.mjs)

The table gives median elapsed time for the full CLI process, including startup and writing the `ai` report. Each build ran once as a warm-up and five times per corpus in alternating order, with `.ts` files and a 50-token minimum.

| Corpus | Baseline | Optimized | Speedup |
| --- | ---: | ---: | ---: |
| NestJS | 517 ms | 457 ms | 1.13× |
| Angular Components | 986 ms | 879 ms | 1.12× |
| Playwright | 1,639 ms | 1,273 ms | 1.29× |
| Next.js | 3,829 ms | 2,830 ms | 1.35× |
| Nx | 6,342 ms | 4,197 ms | 1.51× |

Report SHA-256 matched across builds and with the November references on all five corpora. An additional XML comparison on Angular CDK Table with a 20-token minimum and identifier and literal normalization produced 1,336 duplicate groups and byte-identical reports.

## Stage breakdown on TypeScript 7.1 beta

Measured on 2026-12-17 at `19ec84d`, Apple M1, macOS 26.5.2 arm64, Node 25.9.0. Each corpus ran once as a warm-up and five times in fresh Node processes. The timer starts at CLI `main()` after module loading. All runs used `--extensions ts --minimum-tokens 50 --format ai --no-gitignore --no-config --no-fail-on-violation`, with output redirected to a file. SHA-256 matched the November TypeScript 7.1 reports for all five corpora.

| Corpus | Files | Tokenization | Store tokens | Match engine | Full scan and report | Match-engine share |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NestJS | 1,673 | 175 ms | 29 ms | 37 ms | 326 ms | 11% |
| Angular Components | 2,335 | 437 ms | 100 ms | 152 ms | 925 ms | 16% |
| Playwright | 1,258 | 633 ms | 155 ms | 486 ms | 1,591 ms | 31% |
| Next.js | 4,874 | 840 ms | 236 ms | 1,008 ms | 3,760 ms | 27% |
| Nx | 4,358 | 1,754 ms | 632 ms | 3,360 ms | 7,557 ms | 44% |

Each timing is a median. Tokenization wraps `tokenizeTypeScript`, storage wraps `CpdCore.addFile`, and the match engine wraps `CpdCore.analyze`. The full timing also includes walking the tree, reading source files, and writing the report.

On Nx, halving the match-engine time would reduce the full run from 7.56 to 5.88 s (1.29×) with the other stages held constant. The same calculation gives 1.06–1.18× on the other four corpora. Those are projections before any costs of crossing a native boundary.

A separate V8 sampling run identified `radixSortByHash` as the largest named function inside the match engine on Nx (937 ms of samples) and Next.js (349 ms). Tokenization samples also identified per-token line/column lookup (461 ms on Nx and 185 ms on Next.js). The profile highlighted repeated path conversion in the CLI and file walk (713 ms on Nx and 645 ms on Next.js). These profile samples are separate from the median stage timings above.

## Measurements by stage

These are historical before-and-after measurements recorded in the corresponding commits. The Playwright stage timings come from different revisions, so they cannot be summed into a breakdown of one run.

| Stage | Corpus | Change | Before → after | Source |
| --- | --- | --- | --- | --- |
| Tokenization | Playwright | Used a line map in place of building an AST for token positions | Minimum 2,615 → 1,536 ms (−41%) | [`cce1dec`](https://github.com/BaryshevRS/clone-alert/commit/cce1decad05fc2c56391aabd69643dcdf0a477f0) |
| Match engine | Playwright | Replaced comparator-based grouping with radix sort | Minimum 4,629 → 3,572 ms | [`40709c5`](https://github.com/BaryshevRS/clone-alert/commit/40709c542cc648e4b359680997c0ad001807c3f1) |
| Match engine | Playwright | Cached sorted match positions | Median 4,775 → 2,891 ms (−39%). Minimum 3,427 → 2,631 ms (−23%) | [`020c2e4`](https://github.com/BaryshevRS/clone-alert/commit/020c2e430dd9f86bc0eb482cd4eb355e1abc486a) |

Each of these Playwright comparisons produced byte-identical reports.

## Full CLI measurements

- **Normalize mode.** After changes to match collection and report streaming, five ng-bootstrap packages at a 50-token minimum went from 236 to 7 s and from 5.8 GB to 238 MB of peak memory. Angular Components at a 500-token minimum went from running out of memory above 12 GB to finishing in 6.3 s with 756 MB of peak memory. [Commit `63a0594`](https://github.com/BaryshevRS/clone-alert/commit/63a05943b988857b7c9e4097567b232e9cb82035)
- **PMD CPD comparison.** Five TypeScript corpora with wall time, peak memory, and report hashes. PMD timings include JVM startup. [Raw results and commands](pmd-cpd-2026-11-18.json)

### TypeScript 6.0.3 → 7.1.0-beta

Five timed runs per version, alternating execution order after one warm-up per version. Apple M1, macOS arm64, Node 25.9.0. Each scan used `.ts` files, a 50-token minimum, and the `ai` report format. Report SHA-256 hashes matched for each corpus.

| Corpus | TS 6.0.3 median | TS 7.1.0-beta median | Speedup |
| --- | ---: | ---: | ---: |
| NestJS | 699 ms | 451 ms | 1.55× |
| Angular Components | 1,663 ms | 992 ms | 1.68× |
| Playwright | 2,548 ms | 1,662 ms | 1.53× |
| Next.js | 4,823 ms | 3,789 ms | 1.27× |
| Nx | 8,080 ms | 6,442 ms | 1.25× |

[Raw samples and report hashes](ts7.1-beta-vs-ts6.0.3-2026-11-18.json) · [Benchmark script](../scripts/benchmark-ts-versions.mjs)

## Angular inline templates and tsrs

The recorded measurements cover full runs on Angular corpora. There is no separate timing here for the source-file parse used to extract inline templates, or an A/B comparison with `tsrs`. To evaluate this path, isolate inline-template extraction and compare both backends on the same corpus with identical clone reports.
