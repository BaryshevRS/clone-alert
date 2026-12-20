# Clone-alert performance measurements

## TypeScript 7.1.2 fallback versus tsrs and the Rust match engine

Both variants ran the same Clone Alert build (`f32713f`) with Node 25.9.0.
The fallback uses TypeScript 7.1.2 and the JavaScript match engine.
The native variant uses the tsrs scanner and Rust match engine. Both ran with
one worker, a 50-token minimum, all JavaScript and TypeScript extensions,
external HTML, and Angular inline templates. Each corpus and variant had one
warm-up and five fresh-process samples in alternating order. Time is median
wall time for the full CLI run. Peak RSS is the median of process peaks.
Positive percentages mean more time or memory than the fallback.

| Corpus | TypeScript 7.1.2 fallback | tsrs + Rust | Time change | Peak RSS change |
| --- | ---: | ---: | ---: | ---: |
| Nest | 0.431 s | 0.272 s | -36.95% | -16.92% |
| Angular Components | 1.762 s | 1.002 s | -43.10% | -3.79% |
| Playwright | 1.707 s | 1.011 s | -40.80% | -1.84% |
| Next.js | 5.636 s | 3.766 s | -33.19% | -7.74% |
| Nx | 4.296 s | 2.568 s | -40.22% | +22.12% |
| **Sum of medians** | **13.832 s** | **8.618 s** | **-37.69%** | |

All five reports matched byte for byte, including the TypeScript reports from
the beta comparison below. The local Next.js and Nx corpora have no Git
metadata. [Raw samples and report hashes](typescript-7.1.2-vs-tsrs-rust-2026-12-20.json)

## TypeScript 7.1.2 versus 7.1.0-beta

Both variants ran the same Clone Alert build (`bdfd034`) with Node 25.9.0.
Only TypeScript changed. The Rust addon was disabled and the CLI used one worker,
a 50-token minimum, all JavaScript and TypeScript extensions,
external HTML, and Angular inline templates. Each corpus and version had one
warm-up and five fresh-process samples in alternating order. Time is median
wall time for the full CLI run. Peak RSS is the median of process peaks.
Positive percentages mean more time or memory than the beta.

| Corpus | TypeScript 7.1.0-beta | TypeScript 7.1.2 | Time change | Peak RSS change |
| --- | ---: | ---: | ---: | ---: |
| Nest | 0.430 s | 0.430 s | -0.14% | -0.20% |
| Angular Components | 1.785 s | 1.868 s | +4.61% | -1.45% |
| Playwright | 1.744 s | 1.737 s | -0.37% | -0.51% |
| Next.js | 5.627 s | 5.666 s | +0.69% | -0.13% |
| Nx | 4.268 s | 4.298 s | +0.70% | -0.21% |
| **Sum of medians** | **13.854 s** | **13.998 s** | **+1.04%** | |

All five reports matched byte for byte.
[Raw samples, corpus revisions, and report hashes](typescript-7.1.2-vs-beta-2026-12-20.json)

## CLI scan workers on all JavaScript and TypeScript extensions

Compared `--workers 1` and `--workers 2` with the same Rust addon.
Each corpus used one warm-up and three fresh-process samples per variant in
alternating order. Scans included `.html` and Angular inline templates and
used the same 50-token minimum as the optional TypeScript benchmark. All
reports matched byte for byte. [Timing, peak memory, and report hashes](worker-pool-2026-12-20.json)

## Stage breakdown with the native addon

Profiled the installed `3539dcc` build with Node 25.9.0. Each
case used one warm-up and three fresh-process samples. Timing starts after
module loading. The 50-token runs scan the same extensions as the optional
TypeScript benchmark with Angular inline templates enabled. Stage percentages
divide median stage times by median elapsed time. All five report hashes
match the optional TypeScript benchmark.

Converting scan spans to JavaScript tokens and storing them accounted for
29–44% of elapsed time. The native scanner itself accounted for 4–10%.
Native matching accounted for 54% of the Angular Components Type II run
with both ignore flags and a 500-token minimum.

An experimental report change merged overlapping line ranges per file.
Report hashes stayed identical. Full elapsed time decreased 1.8% on Next.js
and increased 0.4% on Nx over three measured runs per variant after one
warm-up. [Raw stage and report timings](native-stage-breakdown-2026-12-19.json)

## Optional TypeScript fallback

Compared two isolated npm installs using the same Rust addon. The baseline
loads TypeScript at startup and the new version has no TypeScript installed.
Each sample starts a fresh Node process. The comparison uses 21 runs for
`--help` and five runs for each corpus, alternating order after one warm-up per
version. Full scans use a 50-token minimum, include `.html`, and enable Angular
inline templates. [Raw timing, peak RSS, and report hashes](optional-typescript-2026-12-19.json)

## Native Angular inline template extraction

The comparison uses the same tsrs scanner and Rust match engine for both runs.
Only inline template extraction changes between `typescript/sync` and
`tsrs_parser`. The five corpora use a 50-token minimum with
`--angular-inline-templates` enabled and `.html` included. Angular Components
also runs with both Type II flags and a 500-token minimum. A five-token fixture
checks a template that needs the fallback because the surrounding file has a
syntax error. [Extraction counts and report hashes](angular-tsrs-parser-2026-12-19.json)

## Source position parity

Compared the CLI before and after replacing the line-offset map, using the
same tsrs scanner and Rust match engine on both runs. The 50-token AI reports
include `.html` and use `--angular-inline-templates`. A separate five-token
report checks inline templates, escaped Unicode, and external HTML.
[Report hashes and counts](source-position-parity-2026-12-19.json)

## tsrs parity across JavaScript and TypeScript extensions

Compared TypeScript 7.1.0-beta and tsrs with the same Rust match engine on
Nest, Angular Components, Playwright, Next.js, and Nx. The file set includes
`.ts` (including `.d.ts`), `.tsx`, `.jsx`, `.js`, `.mts`, `.cts`, `.mjs`, and
`.cjs`. The comparison checks token text and coordinates, then compares full
AI reports byte for byte. Exact runs use a 50-token minimum. With both Type II
flags enabled, the minimum is 500 for Nest, Angular Components, and Playwright,
and 2,000 for Next.js. The Nx Type II runs matched at the token level. The
full report run was stopped during matching, even at a 10,000-token minimum.
[Per-corpus counts and report hashes](tsrs-tokenizer/all-extensions-2026-12-19.json)

The five corpora contained no `CPD-OFF` markers in the selected files.
Separate fixtures checked `CPD-OFF` / `CPD-ON` in each extension, including
Unicode coordinates, template interpolation, and suppression through EOF.

## Type II clone detection with tsrs normalization

The tsrs adapter applies `--ignore-identifiers` and `--ignore-literals` from
the native scanner's token classes. With PMD tokenization enabled, structural
template atoms keep their original images and text atoms are normalized.
With PMD tokenization disabled, a template with substitutions stays one token.
At the time of this measurement, files containing `CPD-OFF` used the fallback.

The benchmark runs the stock CLI, TypeScript scanning with the Rust match
engine, and tsrs scanning with the same Rust engine. Each run uses both
ignore flags. It uses three rotated, fresh-process samples after one warm-up,
checks the XML against the earlier Type II report hash, and measures peak
process RSS. The cases use a 20-token minimum for CDK Table and 500 tokens
for the full Angular Components corpus. On macOS, a watchdog samples RSS
every 100 ms and stops a run above 896 MiB RSS or 20 seconds. The V8 old
generation is capped at 640 MiB. The benchmark runs one process at a time.

| Corpus | Stock CLI, ms / MiB | TypeScript + Rust, ms / MiB | tsrs + Rust, ms / MiB | tsrs vs TypeScript with Rust, time / RSS |
| --- | ---: | ---: | ---: | ---: |
| Angular CDK Table | 3,149.70 / 254.6 | 1,331.35 / 114.3 | 1,317.49 / 116.3 | −1.0% / +1.7% |
| Angular Components | 4,152.60 / 543.4 | 2,498.23 / 488.4 | 2,217.38 / 446.3 | −11.2% / −8.6% |

With the same Rust engine, tsrs reduced median tokenization time by 77.4%
on CDK Table and 60.4% on Angular Components. Switching from the stock CLI
to the combined path reduced CLI time by 58.2% and 46.6%, respectively.
All 24 XML reports matched their prior references. The highest peak RSS
across individual runs was 548 MiB.

With both flags, the seven-corpus parity pass matched the text, positions,
and order of all 27,514,038 tokens in 26,183 TS, JSX, and TSX files, with no
fallbacks. Each flag also matched independently on Next.js. The Next.js
check with both flags and PMD tokenization disabled matched all tokens.
[Raw samples, token parity, and report hashes](tsrs-tokenizer/normalize-2026-12-17.json)

With the same addons in `bench/` as described below, run from the repository root.

```sh
pnpm run build
node benchmarks/oxc-tokenizer/parity.cjs --tsrs --extensions=ts,jsx,tsx \
  --ignore-identifiers --ignore-literals bench/repos/nextjs bench/repos/angular-components \
  bench/repos/nx bench/repos/material-ui bench/repos/storybook bench/repos/gatsby bench/repos/react
python3 benchmarks/tsrs-tokenizer/normalize-benchmark.py
```

## Rust match engine with identifier and literal normalization

Both variants used the TypeScript 7.1 beta scanner with `--ignore-identifiers`
and `--ignore-literals`. Only the match engine changed. Each
variant ran once as a warm-up and three times in fresh Node processes in
alternating order. Full CLI time includes writing the XML report. Match engine
time includes the native call and JavaScript match construction. Peak RSS is
for the entire process.

| Corpus | Minimum tokens | Clone groups | Match engine | Full CLI | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Angular CDK Table | 20 | 1,336 | 2,783 → 983 ms (−64.7%) | 3,133 → 1,324 ms (−57.7%) | 254 → 115 MiB (−54.9%) |
| Angular Components | 500 | 2,795 | 2,904 → 1,225 ms (−57.8%) | 4,104 → 2,461 ms (−40.0%) | 543 → 477 MiB (−12.2%) |

XML report hashes matched in every run. Use `dist/cli.js` and
`benchmarks/rust-core/cli.cjs` to reproduce the full CLI comparison with the
options in the raw results. [Raw samples and report hashes](rust-core/normalize-2026-12-17.json)

## JSX and TSX with tsrs

The tsrs adapter uses the scanner's JSX mode for both extensions. It keeps
the stock token rules for each extension. JSX template literals remain whole.
TSX keeps PMD-style template tokens and regular expression handling. The
stock TypeScript 7.1 beta scanner needed a progress fix for numeric HTML
entities such as `&#8209;`, which could otherwise repeat a zero-length token.

The token pass checks image, order, and start and end coordinates against
the stock scanner. The timing pass holds the Rust match engine fixed and
changes the scanner. It measures five fresh CLI processes per variant after
one warm-up, alternating their order. Reports use a 50-token minimum with
config and gitignore filtering disabled and are checked by SHA-256.

| Corpus | JSX and TSX files | Matching tokens | Tokenization time | Full CLI time |
| --- | ---: | ---: | ---: | ---: |
| Next.js | 6,338 | 828,644 | −59.8% | −13.8% |
| Material UI | 1,405 | 658,197 | −62.9% | −18.3% |
| Storybook | 866 | 544,543 | −64.6% | −24.9% |
| Gatsby | 145 | 54,001 | −71.5% | −7.5% |
| React | 131 | 21,855 | −79.2% | −6.5% |

Percentages compare median times with TypeScript 7.1 beta. All 2,107,240
tokens in 8,885 files and all report hashes matched. The five combined
reports also matched the unmodified match engine in the stock CLI. No files
needed the fallback. The separate JSX-only runs saved 77.5–77.9% on tokenization and
0.6–3.9% on the full CLI. The TSX-only runs saved 58.5–64.4% on tokenization
and 12.5–18.0% on the full CLI. The five original TypeScript corpora also
matched all 24,708,524 tokens. The benchmark used Node 25.9.0, tsrs
7.1.0-beta.tsrs9, and the Rust engine from `50de374`.
[Raw samples, corpus commits, and report hashes](tsrs-tokenizer/jsx-tsx-2026-12-17.json)

With the same addons in `bench/` as described below, run the comparison
from the repository root. Pass `--extensions=jsx` or `--extensions=tsx` to
measure an extension on its own.

```sh
pnpm run build
node benchmarks/oxc-tokenizer/parity.cjs --tsrs --extensions=jsx,tsx \
  bench/repos/nextjs bench/repos/material-ui bench/repos/storybook bench/repos/gatsby bench/repos/react
node benchmarks/oxc-tokenizer/benchmark.cjs --compare-tsrs-scanner --extensions=jsx,tsx \
  bench/repos/nextjs bench/repos/material-ui bench/repos/storybook bench/repos/gatsby bench/repos/react
```

## Parallel scanning with tsrs and the Rust match engine

The one-thread run reads and scans on the main thread. The two- and four-thread
runs use that many scan workers. Each worker reads files and scans token spans
in batches of 16 files, with one batch in flight per worker. The main thread
receives the span buffers, constructs CPD tokens and ingests files in input
order. The same Rust engine then searches the complete token stream in all
three variants.

The benchmark runs the full CLI in a fresh Node process, checks the report
hash against the previous reference, and records the peak resident memory of
the process including the workers. There is one warm-up and five timed runs
per variant and corpus. Run order rotates in each round. The `.ts` corpus,
minimum token count, and report options match the previous combined benchmark.

| Corpus | 1 thread, ms / MiB | 2 threads, ms / MiB | 2 threads, time / memory change | 4 threads, ms / MiB | 4 threads, time / memory change |
| --- | ---: | ---: | ---: | ---: | ---: |
| NestJS | 264.34 / 140.3 | 248.42 / 152.4 | −6.0% / +8.6% | 250.09 / 166.6 | −5.4% / +18.8% |
| Angular Components | 520.84 / 277.7 | 470.15 / 307.3 | −9.7% / +10.6% | 480.97 / 330.1 | −7.7% / +18.9% |
| Playwright | 745.35 / 478.2 | 692.51 / 532.0 | −7.1% / +11.3% | 707.33 / 534.5 | −5.1% / +11.8% |
| Next.js | 1,877.02 / 757.1 | 1,744.02 / 761.6 | −7.1% / +0.6% | 1,707.01 / 774.2 | −9.1% / +2.3% |
| Nx | 2,445.32 / 1,337.5 | 2,331.44 / 1,345.0 | −4.7% / +0.6% | 2,362.91 / 1,365.5 | −3.4% / +2.1% |

Percentages compare the medians against one scan thread in the same series.
Two workers had the lowest median time on four corpora. Four workers had
the lowest median time on Next.js and the highest median peak memory on
every corpus. On Next.js, the four-worker median saved 37 ms over two
workers and used 12.6 MiB more peak memory, with overlapping time samples.
All 90 report hashes matched their corpus references. The benchmark used Node
25.9.0, tsrs 7.1.0-beta.tsrs9, and the Rust engine from `50de374`. [Raw samples and report hashes](tsrs-tokenizer/parallel-scan-2026-12-17.json)

With the same tsrs and Rust engine addons built in `bench/` as described below,
run the benchmark from the repository root.

```sh
pnpm run build
python3 benchmarks/tsrs-tokenizer/parallel-benchmark.py
```

## Full CLI summary against TypeScript 7.1 beta

Each cell is the percentage change in full CLI time against the standard
TypeScript 7.1 beta scanner and standard match engine from the same
benchmark series. Negative values mean shorter runs. The two combined
variants share one baseline, measured in the same rotating series as both
variants. The standalone columns use the earlier runs linked below.

| Corpus | TS 7.1 optimizations | Oxc | tsrs | ts-rust | Rust engine | Oxc + Rust engine | tsrs + Rust engine |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NestJS | −11.6% | −25.4% | −27.1% | −26.4% | −9.7% | −31.6% | −35.5% |
| Angular Components | −10.9% | −25.1% | −27.5% | −24.6% | −7.6% | −32.8% | −35.9% |
| Playwright | −22.3% | −17.2% | −24.3% | −29.6% | −16.7% | −38.1% | −40.6% |
| Next.js | −26.1% | −10.0% | −11.4% | −11.0% | −11.6% | −23.7% | −26.7% |
| Nx | −33.8% | −12.4% | −13.1% | −13.0% | −25.4% | −39.0% | −34.8% |

Oxc, tsrs, and ts-rust on their own use the standard match engine. The
standalone Rust engine uses the standard scanner. The TS 7.1 optimization
column compares the algorithm before and after the hash grouping and token
position changes. [Oxc and tsrs samples](tsrs-tokenizer/results-2026-12-17.json),
[ts-rust samples](ts-rust-tokenizer/results-2026-12-17.json),
[Rust engine samples](rust-core/results-2026-12-17.json).

The combined series used five timed runs per variant after one warm-up,
with a fresh Node process each time. It scanned `.ts` files with a
50-token minimum, with config and gitignore filtering disabled and an
`ai` report written to disk. All report hashes matched between variants
and against the earlier reference reports on all five corpora.
[Combined samples and report hashes](rust-core/combined-cli-summary-2026-12-17.json)

```sh
node benchmarks/oxc-tokenizer/benchmark.cjs --summary-rust-core \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

## Oxc and tsrs with the same Rust match engine

This run keeps the Rust match engine fixed and compares the Oxc and tsrs
tokenizers. Each variant runs in a fresh Node process, with five timed runs
per corpus and one warm-up, alternating their order each round. The CLI
scans `.ts` files with a 50-token minimum, writes an `ai` report, and disables
config and gitignore filtering.

| Corpus | tsrs + Rust CLI, ms | Oxc + Rust CLI, ms | Oxc CLI time vs tsrs | Oxc tokenization time vs tsrs |
| --- | ---: | ---: | ---: | ---: |
| NestJS | 268.47 | 279.41 | +4.1% | +16.7% |
| Angular Components | 523.93 | 546.18 | +4.2% | +10.8% |
| Playwright | 802.69 | 830.26 | +3.4% | +19.1% |
| Next.js | 1,919.37 | 1,995.51 | +4.0% | +13.9% |
| Nx | 2,537.28 | 2,538.97 | +0.1% | +3.2% |

Percentages measure how much longer Oxc took relative to tsrs in the same run.
The benchmark used Node 25.9.0, Rust 1.100.1,
Oxc 0.163.0, tsrs 7.1.0-beta.tsrs9, and the engine from `50de374`.
All five report hashes matched between variants and against the prior
reference reports. [Raw samples and report hashes](oxc-tokenizer/oxc-vs-tsrs-rust-core-2026-12-17.json)

Build the Oxc and tsrs tokenizers and the Rust engine as described below,
then run the direct comparison.

```sh
node benchmarks/oxc-tokenizer/benchmark.cjs --compare-rust-core \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

## tsrs scanner with the Rust match engine

This run compares the standard CLI, the native tsrs scanner with the standard
match engine, and the tsrs scanner with the Rust match engine. Each variant
runs in a fresh Node process, with five timed runs per corpus and one warm-up,
rotating their order each round. The CLI scans `.ts` files with a 50-token
minimum, writes an `ai` report, and disables config and gitignore filtering.

| Corpus | Standard CLI, ms | tsrs, ms | tsrs + Rust engine, ms | tsrs vs standard | Combined vs standard | Combined vs tsrs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NestJS | 440.57 | 308.93 | 273.27 | −29.9% | −38.0% | −11.5% |
| Angular Components | 810.38 | 591.79 | 552.67 | −27.0% | −31.8% | −6.6% |
| Playwright | 1,240.10 | 951.99 | 760.55 | −23.2% | −38.7% | −20.1% |
| Next.js | 2,585.47 | 2,284.06 | 1,883.64 | −11.7% | −27.1% | −17.5% |
| Nx | 4,164.77 | 3,564.24 | 2,643.05 | −14.4% | −36.5% | −25.8% |

The benchmark used Node 25.9.0 and Rust 1.100.1.
The standard scanner was TypeScript 7.1.0-beta. The native scanner was
`tsrs_scanner` 7.1.0-beta.tsrs9, and the Rust engine came from `50de374`.
All report hashes matched across variants and against the prior reference
reports on all five corpora. [Raw samples and report hashes](tsrs-tokenizer/combined-rust-core-2026-12-17.json)

Build both native addons as described below, then run the combined benchmark.

```sh
node benchmarks/oxc-tokenizer/benchmark.cjs --tsrs-rust-core \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

## tsrs native scanner experiment

The adapter calls `tsrs_scanner::Scanner` from the published Rust crate
`tsrs_scanner` 7.1.0-beta.tsrs9, which targets TypeScript 7.1 beta. It uses a
temporary `tsrs_core` arena for each file and
exports only token spans through the same Node-API bridge used for Oxc. The
adapter applies the existing CPD rules for template and regex rescans. The
CLI comparison keeps the standard match engine and includes offset conversion
and CPD token construction. [Scanner source](https://github.com/oxc-project/tsrs/blob/982472047384ee68363d543cdfdb4a3b9c407f95/crates/tsrs_scanner/src/scanner.rs)

| Corpus | Tokenization TS | Tokenization Oxc | Tokenization tsrs | CLI TS | CLI Oxc | CLI tsrs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NestJS | 177.65 | 70.08 | 58.69 | 468.79 | 349.90 | 341.72 |
| Angular Components | 394.27 | 193.33 | 167.32 | 882.87 | 661.52 | 640.09 |
| Playwright | 558.91 | 306.34 | 252.01 | 1,375.47 | 1,138.79 | 1,041.61 |
| Next.js | 704.00 | 390.41 | 340.75 | 2,769.85 | 2,493.62 | 2,453.20 |
| Nx | 1,222.46 | 728.08 | 691.98 | 4,276.12 | 3,746.48 | 3,716.79 |

Times are milliseconds. These are medians from five fresh processes per
tokenizer after one warm-up, with the order rotated each round. The run used
Node 25.9.0, Rust 1.100.1, TypeScript
7.1.0-beta, and Oxc 0.163.0. All runs used the standard match engine at
`a3da26d`, a 50-token minimum, and `ai` reports for `.ts` files, with gitignore
filtering and config loading disabled.

The tsrs path matched the text, order, and start and end coordinates of all
24,708,524 tokens in 14,498 files without using the TypeScript fallback. All
three CLI variants produced the same SHA-256 report hashes on all five
corpora. [Raw samples, token counts, and report hashes](tsrs-tokenizer/results-2026-12-17.json)

On macOS, with Rust, Cargo, Clang, and the installed Node.js headers, build the
addon from the repository root.

```sh
pnpm run build
cargo build --release --locked --manifest-path native/Cargo.toml \
  --target-dir bench/tsrs-tokenizer-build
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  native/scan_bridge.c \
  bench/tsrs-tokenizer-build/release/libclone_alert_tsrs_scanner.a \
  -o bench/tsrs-tokenizer-build/tsrs-tokenizer.node
node benchmarks/oxc-tokenizer/parity.cjs --tsrs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
node benchmarks/oxc-tokenizer/benchmark.cjs --tsrs \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

The timing command compares TypeScript, Oxc, and tsrs in the same run and
requires the Oxc addon built below.

## ts-rust scanner experiment

This experiment measures `ts-rust` as a performance reference. The standard
`clone-alert` CLI uses the TypeScript 7.1.0-beta scanner.

The adapter calls `goport_core::frontend::scanner::Scanner` from
[`pingdotgg/ts-rust` at `91f3d02`](https://github.com/pingdotgg/ts-rust/commit/91f3d021c4f1f102cebee704ac285e85ae0c8ff5).
It drives template and regex rescans with the same rules as `clone-alert`.
The Node bridge uses the same token format and coordinate conversion as the Oxc
experiment. The benchmark covers default CPD tokenization for `.ts` files.

| Corpus | Tokenization TS | Tokenization Oxc | Tokenization ts-rust | CLI TS | CLI Oxc | CLI ts-rust |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| NestJS | 185.77 | 77.40 | 59.88 | 492.46 | 373.70 | 362.41 |
| Angular Components | 417.99 | 229.11 | 181.56 | 952.12 | 816.83 | 718.28 |
| Playwright | 688.06 | 362.80 | 276.33 | 1,673.37 | 1,349.40 | 1,178.15 |
| Next.js | 783.91 | 428.78 | 367.54 | 3,141.86 | 2,774.94 | 2,795.39 |
| Nx | 1,406.03 | 779.64 | 809.46 | 4,814.17 | 3,997.39 | 4,189.46 |

Times are milliseconds. The benchmark used Node 25.9.0 and Rust 1.100.1. The TypeScript baseline was 7.1.0-beta. Oxc was 0.163.0.
Each tokenizer ran once as a warm-up and five times in fresh processes, with the
order rotated each round. The CLI used the standard match engine at `a3da26d`,
a 50-token minimum, and the `ai` report format. Gitignore and config loading
were disabled. [Raw samples, token counts, and hashes](ts-rust-tokenizer/results-2026-12-17.json)

For `ts-rust`, all 24,708,524 tokens in 14,498 files matched the TypeScript
baseline in text, order, and coordinates without any fallback. All three builds
produced the same report hashes on all five corpora.

Build and compare on macOS with Rust, Cargo, Clang, and Node.js headers.

```sh
pnpm run build
mkdir -p bench/ts-rust-tokenizer-build/upstream
curl -fLSs 'https://codeload.github.com/pingdotgg/ts-rust/tar.gz/91f3d021c4f1f102cebee704ac285e85ae0c8ff5' \
  -o bench/ts-rust-tokenizer-build/upstream.tar.gz
tar -xzf bench/ts-rust-tokenizer-build/upstream.tar.gz --strip-components=1 \
  -C bench/ts-rust-tokenizer-build/upstream
cargo build --release --locked --manifest-path benchmarks/ts-rust-tokenizer/Cargo.toml \
  --target-dir bench/ts-rust-tokenizer-build
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  native/scan_bridge.c \
  bench/ts-rust-tokenizer-build/release/libclone_alert_ts_rust_scanner.a \
  -o bench/ts-rust-tokenizer-build/ts-rust-tokenizer.node
node benchmarks/oxc-tokenizer/parity.cjs --ts-rust \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
node benchmarks/oxc-tokenizer/benchmark.cjs --all \
  bench/repos/nest bench/repos/angular-components bench/repos/playwright \
  bench/repos/nextjs bench/repos/nx
```

The `--all` command also requires the Oxc build described below. Use
`--ts-rust` to compare only the native scanner and the TypeScript baseline.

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
disabled. The benchmark used Node 25.9.0, Rust 1.100.1, and
TypeScript 7.1.0-beta. [Raw samples, token counts, and report hashes](oxc-tokenizer/results-2026-12-17.json)

On macOS, with Rust, Cargo, Clang, and the headers from the installed Node.js,
run the following from the repository root.

```sh
pnpm run build
cargo build --release --locked --manifest-path benchmarks/oxc-tokenizer/Cargo.toml \
  --target-dir bench/oxc-tokenizer-build
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  native/scan_bridge.c \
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

Measured on 2026-12-17 with Node 25.9.0 and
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
  native/core.rs -o bench/rust-core-build/libclone_alert_rust.a
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -Wall -Wextra -Werror -bundle -undefined dynamic_lookup -I "$node_include" \
  native/match_bridge.c bench/rust-core-build/libclone_alert_rust.a \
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

Used Node 25.9.0. [Benchmark script](../scripts/benchmark-ts-versions.mjs)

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

Measured on 2026-12-17 at `19ec84d` with Node 25.9.0. Each corpus ran once as a warm-up and five times in fresh Node processes. The timer starts at CLI `main()` after module loading. All runs used `--extensions ts --minimum-tokens 50 --format ai --no-gitignore --no-config --no-fail-on-violation`, with output redirected to a file. SHA-256 matched the November TypeScript 7.1 reports for all five corpora.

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

Five timed runs per version, alternating execution order after one warm-up per version. The benchmark used Node 25.9.0. Each scan used `.ts` files, a 50-token minimum, and the `ai` report format. Report SHA-256 hashes matched for each corpus.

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
