# clone-alert

> Find copy-paste code in your monorepo and block new duplicates in CI.

 [![AI slop](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/BaryshevRS/stopslop/main/stopslop-badge.json)](https://github.com/BaryshevRS/stopslop) [![clone-alert](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/BaryshevRS/clone-alert/main/clone-alert-badge.json)](#duplication-badge) [![npm version](https://img.shields.io/npm/v/clone-alert.svg)](https://www.npmjs.com/package/clone-alert) [![CI](https://github.com/BaryshevRS/clone-alert/actions/workflows/ci.yml/badge.svg)](https://github.com/BaryshevRS/clone-alert/actions/workflows/ci.yml)

**clone-alert** finds repeated code in JavaScript, TypeScript, React, Vue, Svelte, and Angular templates. Add optional grammars for 16 more languages, including Python, Go, Rust, Java, and YAML.

```sh
npx clone-alert --files src
```

## Why clone-alert?

- **Spend less time scanning.** Full scans took **37.7% less time** with the native engine than with the TypeScript 7.1.2 fallback across five repositories. [See the results](#benchmarks).
- **Catch renamed copies.** Use `--ignore-identifiers` and `--ignore-literals` to find duplicated logic even when variable names or values have changed.
- **Scan code and templates together.** Find repeated code in JSX/TSX, Vue and Svelte components, and Angular HTML or inline templates.
- **Block new duplicates in CI.** Record existing duplicates in a [baseline](#baseline-adopting-an-existing-project) and fail the build when new ones appear.
- **Send results where you work.** Use [SARIF for GitHub Code Scanning](#github-code-scanning-sarif), PMD-style XML for existing pipelines, or [compact reports for coding agents](#ai-friendly-reports).

## Supported languages & frameworks

| Language / framework | Extensions | Notes |
| --- | --- | --- |
| TypeScript | `.ts`, `.mts`, `.cts` | PMD `typescript` token granularity by default |
| TSX / JSX | `.tsx`, `.jsx` | React‑style components |
| JavaScript | `.js`, `.mjs`, `.cjs` | Native scanner tokenization |
| Vue | `.vue` | `<script>`, `<script setup>` and `<template>` markup |
| Svelte | `.svelte` | `<script>` and markup (**requires Svelte 5+**) |
| Angular | `.html`, `.htm`, inline templates | External and `@Component` inline templates |
| Python | `.py` | Optional Tree-sitter grammar |
| Go | `.go` | Optional Tree-sitter grammar |
| Rust | `.rs` | Optional Tree-sitter grammar |
| PHP | `.php` | Optional Tree-sitter grammar |
| YAML | `.yaml`, `.yml` | Optional Tree-sitter grammar |
| Java | `.java` | Optional Tree-sitter grammar |
| C# | `.cs` | Optional Tree-sitter grammar |
| C | `.c`, `.h` | Optional Tree-sitter grammar |
| C++ | `.cc`, `.cpp`, `.cxx`, `.c++`, `.hh`, `.hpp`, `.hxx`, `.h++` | Optional Tree-sitter grammar |
| Kotlin | `.kt`, `.kts` | Optional Tree-sitter grammar |
| Swift | `.swift` | Optional Tree-sitter grammar |
| Ruby | `.rb`, `.rbw`, `.gemspec` | Optional Tree-sitter grammar |
| Lua | `.lua` | Optional Tree-sitter grammar |
| Bash | `.sh`, `.bash`, `.bats` | Optional Tree-sitter grammar |
| SQL | `.sql` | Optional Tree-sitter grammar |
| Elixir | `.ex`, `.exs` | Optional Tree-sitter grammar |

## Installation

Add it as a dev dependency:

```sh
npm install --save-dev clone-alert
# or
pnpm add -D clone-alert
# or
yarn add -D clone-alert
```

Or run it once, without installing:

```sh
npx clone-alert --minimum-tokens 50 --files src
```

Requires **Node.js 22.13+**.

Prebuilt native binaries are available for Windows, macOS, and glibc Linux on x64 and ARM64. The TypeScript fallback is included and runs automatically when a native binary is unavailable.

### Optional Tree-sitter languages

Install the shared Tree-sitter binding and the grammars you want. Choose the
extensions from the table for a scan or add them to `extensions` in the config.
Grammar packages follow the pattern `@ast-grep/lang-<name>` (for example,
`@ast-grep/lang-csharp` for C# and `@ast-grep/lang-cpp` for C++).

```sh
npm install -D @ast-grep/napi @ast-grep/lang-yaml @ast-grep/lang-java
npx clone-alert --extensions yaml,yml,java --files .
```

Tree-sitter tokens match other tokens from the same language. Scans
support `CPD-OFF` / `CPD-ON`, `--ignore-identifiers`, and `--ignore-literals`.
The CLI loads grammars only for languages found among the selected files.

## Quick start

```sh
# Scan a folder and print a human‑readable report.
# Like PMD CPD, this exits 4 when duplication is found — so it fails CI out of the box.
clone-alert --minimum-tokens 50 --files src

# Just want the report, never a failing exit code? Opt out:
clone-alert --minimum-tokens 50 --files src --no-fail-on-violation

# Machine‑readable output for dashboards (don't fail the job that builds the artifact)
clone-alert --format json --files src,packages --no-fail-on-violation > duplication.json

# Adopt an existing project: accept today's clones, fail only on new ones
clone-alert --files src --baseline .clone-alert-baseline.json --update-baseline
clone-alert --files src --baseline .clone-alert-baseline.json --fail-on-violation
```

## AI-friendly reports

clone-alert includes compact output modes for AI coding agents, LLM pipelines,
and documentation examples. Use these recipes when you want an agent to find
duplicate-code hot spots without spending context on repeated source code.

### How do I get an AI-friendly duplicate-code report?

Use `--format ai` when passing clone locations to Codex, Claude Code, Cursor, or
another coding agent:

```sh
npx clone-alert --format ai --files src --no-fail-on-violation
```

Example output:

```text
core.ts:120-180 ~ index.ts:44-103
vue.ts:20-75 ~ svelte.ts:18-70
---
2 clones · 4.8% duplicated lines
```

The `ai` reporter strips shared directory prefixes, omits duplicated source
fragments, and prints one compact line per clone. That gives the agent exact
files and ranges to inspect while keeping the prompt small.

### How do I ask an agent to fix duplicates?

Give the agent the `ai` report plus one concrete instruction:

```text
Run clone-alert with --format ai, inspect each reported range, and refactor only
the duplicated behavior. Keep public APIs unchanged and rerun the test suite.
```

For large reports, start with the highest-token or most repeated clones first.
For intentional duplication, prefer a baseline or `CPD-OFF` / `CPD-ON` markers
over broad excludes, so future accidental clones still show up.

### How do I fail CI only on new duplicates?

Use a baseline when adopting clone-alert in a project that already has known
duplication:

```sh
npx clone-alert --files src --baseline .clone-alert-baseline.json --update-baseline
npx clone-alert --files src --baseline .clone-alert-baseline.json --fail-on-violation
```

The baseline stores content fingerprints, not line numbers, so accepted clones
stay suppressed when code moves or lines shift.

### How do I surface duplicates in GitHub Code Scanning?

Use the GitHub Action for a one-step setup, or emit SARIF directly:

```sh
npx clone-alert --format sarif --files src --no-fail-on-violation > clone-alert.sarif
```

SARIF is best for repository security/code-quality dashboards. The `ai` format is
best for agent prompts and compact documentation examples.

### Which report format should I use?

| Use case | Format |
| --- | --- |
| Human terminal output | `text` |
| AI coding agents and LLM prompts | `ai` |
| GitHub Code Scanning | `sarif` |
| Dashboards or custom tooling | `json` |
| PMD-compatible integrations | `xml`, `csv`, `csv_with_linecount_per_file` |

## Usage

```sh
clone-alert [options] [<path>...]
```

### CLI options

| Option | Description |
| --- | --- |
| `--files <path[,path...]>` | Files or directories to scan. Can be repeated. |
| `--file-list <path>` | Read newline-separated paths to scan from a file. |
| `--minimum-tokens <n>` | Minimum duplicated token span. Default: `50`. |
| `--minimum-tile-size <n>` | Alias for `--minimum-tokens`. |
| `--format <fmt>` | `text` (default), `xml`, `json`, `sarif`, `csv`, `csv_with_linecount_per_file`, `markdown`, `ai`, `shields`. `sarif` targets GitHub Code Scanning; the two `csv` formats mirror PMD's CSV renderers. `xml`/`json`/`markdown` embed the duplicated code (PMD's `<codefragment>`, a jscpd-style `fragment` field, and a fenced code block respectively). `ai` is a compact, token-frugal listing for LLM pipelines. `shields` prints a [shields.io endpoint](#duplication-badge) JSON for a duplication badge. `text` and `ai` end with a `N clones · X% duplicated lines` summary. |
| `--extensions <ext[,ext...]>` | Extensions to include during recursive scans. |
| `--exclude <glob[,glob...]>` | Exclude files or directories (glob). Can be repeated. Prunes the walk, not a post-filter — excluded directories are never read. |
| `--non-recursive` | Scan only the top level of each directory. |
| `--workers <1\|2>` | Use up to two scan workers. Default: `2`. Set `1` for sequential scans. |
| `--gitignore` / `--no-gitignore` | Skip files ignored by `.gitignore` (nested files and the repo-root file honored). On by default. |
| `--skip-duplicate-files` | Skip files with the same name and byte length (PMD parity). |
| `--skip-lexical-errors` | Skip files that fail to tokenize instead of aborting the whole run. |
| `--ignore-identifiers` / `--no-ignore-identifiers` | Normalize or compare identifier names. Strict by default, like PMD. |
| `--ignore-literals` / `--no-ignore-literals` | Normalize or compare literals. Strict by default, like PMD. |
| `--pmd-typescript-compatibility` / `--no-…` | Match PMD `typescript` granularity for `.ts/.tsx` (split template literals into atoms, collapse regexp). On by default. |
| `--svelte-templates` / `--no-svelte-templates` | Tokenize `.svelte` markup, not just `<script>`. On by default. |
| `--vue-templates` / `--no-vue-templates` | Tokenize `.vue` markup, not just `<script>`. On by default. |
| `--angular-inline-templates` | Also scan Angular `@Component` inline templates. |
| `--skip-angular-inline-templates` | Do not scan inline Angular templates (explicit default). |
| `--fail-on-violation` / `--no-fail-on-violation` | Exit with code `4` when duplications are found. **On by default**, like PMD CPD; pass `--no-fail-on-violation` to always exit `0`. |
| `--baseline <path>` | Ignore duplications recorded in this baseline file; report and fail only on **new** ones. Matched by content fingerprint, so accepted clones stay suppressed even after the code moves. |
| `--update-baseline` | Write/regenerate the baseline file at `--baseline` with all current duplications, then exit `0`. Run once to adopt existing debt. |
| `--config <path>` | Read options from a JSON config file. Default: `clone-alert.config.json` in the current directory, if present. |
| `--no-config` | Ignore any `clone-alert.config.json`. |
| `-h, --help` | Show help. |
| `-V, --version` | Show version. |

Default extensions:

```text
.ts  .tsx  .js  .jsx  .mts  .cts  .mjs  .cjs  .vue  .svelte  .html  .htm
```

### Examples

```sh
# Strict, PMD‑like scan of a source tree, fail the build on any clone
clone-alert --minimum-tokens 30 --files src --fail-on-violation

# PMD‑style XML report across several paths
clone-alert --minimum-tokens 50 --format xml src test

# JSON report for a monorepo, excluding generated code
clone-alert --format json --files src,packages --exclude '**/generated/**'

# Find renamed clones by normalizing identifiers and literals
clone-alert --minimum-tokens 40 --ignore-identifiers --ignore-literals --files src
```

### Configuration file

Instead of repeating flags on every run (and across CI, the GitHub Action, and
local scripts), commit a `clone-alert.config.json` to the project root. It is
picked up automatically from the current directory:

```json
{
  "paths": ["src"],
  "minimumTokens": 70,
  "extensions": ["ts", "tsx", "vue"],
  "exclude": ["**/*.spec.ts", "**/generated/**"],
  "vueTemplates": false
}
```

```sh
clone-alert                      # uses clone-alert.config.json
clone-alert --format json        # CLI flags win over the config
clone-alert --config ci.json     # read a specific file
clone-alert --no-config          # ignore the config entirely
```

- **Keys** mirror the CLI options in camelCase: `paths`, `extensions`,
  `exclude`, `minimumTokens`, `format`, `failOnViolation`, `gitignore`,
  `nonRecursive`, `skipDuplicateFiles`, `skipLexicalErrors`, `ignoreIdentifiers`,
  `ignoreLiterals`, `pmdTypescriptCompatibility`, `svelteTemplates`,
  `vueTemplates`, `angularInlineTemplates`, `baseline`. All are optional.
- **Precedence** is `CLI flag > config file > built-in default`.
- `extensions` **replaces** the default set; `exclude` is **added** to any
  `--exclude` flags; positional CLI paths **replace** the config's `paths`.
- Unknown keys and wrong value types are reported as errors, so typos surface
  immediately.

## PMD CPD compatibility

clone-alert uses PMD-style duplicate detection and supports PMD-style XML reports. The JavaScript and TypeScript compatibility tests use PMD's own fixtures. Compatibility mode is enabled by default.

## Frontend templates

For `.vue`, `.svelte`, and Angular HTML, clone-alert uses the optional peer packages `@vue/compiler-sfc`, `svelte`, and `@angular/compiler`. If a package isn't installed, matching files are skipped with a warning.

- **Vue** — binding and interpolation expressions (`{{ }}`, `:prop`, `v-if`, `@event`) are tokenized as TypeScript in the component scope, so a duplicated expression across `<template>` and `<script setup>` is caught too.
- **Svelte** — markup tokenization requires **Svelte 5+** (it relies on the modern `ast.fragment` AST). On Svelte 3/4 only `<script>` is scanned, silently and without errors.
- **Angular** — inline templates are **off by default** to keep TypeScript mode closer to PMD CPD. Enable `--angular-inline-templates` to scan them as a clone-alert extension.

Markup and code often want different thresholds (markup is noisy at a low `--minimum-tokens`), so the template layers sit behind toggles. Run two passes for the best of both:

```sh
# Code at a low threshold, markup at a high one (two runs)
clone-alert --minimum-tokens 40 --no-svelte-templates --files src
clone-alert --minimum-tokens 150 --files src
```

## Suppressing duplication

Wrap intentional or generated duplication in `CPD-OFF` / `CPD-ON` comments and it won't be reported:

```ts
// CPD-OFF
const generatedTableA = { /* ... */ };
const generatedTableB = { /* ... */ };
// CPD-ON
```

## Baseline (adopting an existing project)

A fresh project can have thousands of pre‑existing clones — enough to light up CI red on day one. A **baseline** lets you accept that debt and gate only on what's added afterwards.

Generate it once, commit it, then check against it in CI:

```sh
# 1. Record today's duplications (writes the file, exits 0)
clone-alert --files src --baseline .clone-alert-baseline.json --update-baseline

# 2. In CI: fail only on clones not in the baseline
clone-alert --files src --baseline .clone-alert-baseline.json --fail-on-violation
```

The baseline is a small, sorted JSON file you commit and review in pull requests:

```json
{
  "version": 1,
  "clones": [
    {
      "fingerprint": "00a034a93cd6e7e3",
      "tokens": 414,
      "files": ["src/server/webkit/webview/wvPage.ts", "src/server/webkit/wkPage.ts"]
    }
  ]
}
```

Each clone is matched by a **content fingerprint** hashed over its tokens only — no line numbers, no file paths. So a baselined clone stays suppressed when the code is moved, reformatted, or shifted by edits above it, and the file produces a stable, churn‑free diff. Introduce a genuinely new duplication and CI fails on that one alone. Re‑run `--update-baseline` to re‑adopt after an intentional change.

> The baseline filters the already‑computed match set, so it adds no measurable cost to a scan — there's no separate cache to persist between CI runs.

## GitHub Code Scanning (SARIF)

`--format sarif` emits a SARIF 2.1.0 log that GitHub ingests as code‑scanning alerts, shown inline in pull requests and in the repository's Security tab. Each duplication's stable content fingerprint is written to `partialFingerprints`, so GitHub tracks an alert across commits and **does not re‑raise it when the clone simply moves**. Artifact URIs are relative to the working directory, so they map onto the checked‑out tree.

### Use the GitHub Action

The quickest way — one step, SARIF uploaded for you:

```yaml
# .github/workflows/clone-alert.yml
name: clone-alert
on: [push, pull_request]
jobs:
  duplication:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write   # required to upload SARIF
    steps:
      - uses: actions/checkout@v4
      - uses: BaryshevRS/clone-alert@v1
        with:
          paths: src
          minimum-tokens: 100
          # fail-on-violation: false   # report-only: surface clones as alerts, don't fail the job
```

> [!IMPORTANT]
> **The `permissions:` block is required.** GitHub Actions grants a job no
> permissions by default, so without it the SARIF upload fails. You need:
> - `security-events: write` — to upload the SARIF report to Code Scanning (the only line that's strictly required);
> - `contents: read` — to let `actions/checkout` read your code.
>
> If you only want a pass/fail gate and **no** Code Scanning alerts, set
> `upload-sarif: false` and you can drop `security-events: write`.

**Inputs** (all optional): `paths` (default `.`), `minimum-tokens` (`100`), `extensions`, `exclude`,
`fail-on-violation` (`true`), `upload-sarif` (`true`), `sarif-file` (`clone-alert.sarif`),
`category` (`clone-alert`), `version` (`latest`), `working-directory` (`.`).
**Outputs:** `exit-code` (`0` clean / `4` duplicates found), `sarif-file`.

### Or wire it up manually

```yaml
# .github/workflows/clone-alert.yml
name: clone-alert
on: [push, pull_request]
jobs:
  duplication:
    runs-on: ubuntu-latest
    permissions:
      security-events: write   # required to upload SARIF
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      # --no-fail-on-violation so the step exits 0 and the SARIF still uploads;
      # GitHub surfaces the duplications as code-scanning alerts instead.
      - run: npx clone-alert src --format sarif --no-fail-on-violation > clone-alert.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: clone-alert.sarif
```

Combine it with a committed `--baseline` to surface only the duplications added after adoption.

## Duplication badge

Show off how clean your codebase is with a [shields.io](https://shields.io/badges/endpoint-badge) badge. `--format shields` prints a shields **endpoint JSON** to stdout — host it (a committed file, a gist, anywhere reachable) and point shields at it:

```sh
clone-alert src --minimum-tokens 70 --format shields --no-fail-on-violation > clone-alert-badge.json
```

```md
[![clone-alert](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/OWNER/REPO/main/clone-alert-badge.json)](https://github.com/BaryshevRS/clone-alert)
```

shields fetches the JSON and renders the badge, so it refreshes whenever you regenerate the file. The color comes from a fixed scale, tuned to reward near‑zero duplication:

| Result | Color | |
| --- | --- | --- |
| **0 clones** | 🟢 bright green | the flex — zero copy‑paste |
| **≤ 3%** | 🟢 green | clean |
| **≤ 10%** | 🟡 yellow | has some debt |
| **> 10%** | 🔴 red | needs attention |

The percentage is `duplicated lines / total scanned lines`, so it tracks your chosen `--minimum-tokens` (and which files you scan — exclude `**/*.test.*` and fixtures to badge production code only). Regenerate it in CI to keep it fresh:

```yaml
      - run: npx clone-alert src --minimum-tokens 70 --format shields --no-fail-on-violation > clone-alert-badge.json
      # then commit the file (or push it to a gist) so shields serves the latest value
```

## Programmatic API

clone-alert ships with TypeScript types and a small Node API:

```ts
import { Cpd } from 'clone-alert';

const cpd = new Cpd({ minTileSize: 50 });
cpd.addPath('src/a.ts');
cpd.addPath('src/b.ts');

const matches = cpd.run();
console.log(cpd.report(matches));
```

## Benchmarks

The native engine (tsrs + Rust) cut total scan time from **13.83 s to 8.62 s** versus the TypeScript 7.1.2 fallback. All five duplicate reports were identical.

| Repository | TypeScript fallback | Native engine | Less time | Peak memory change |
| --- | ---: | ---: | ---: | ---: |
| Nest | 0.43 s | 0.27 s | 37.0% | -16.9% |
| Angular Components | 1.76 s | 1.00 s | 43.1% | -3.8% |
| Playwright | 1.71 s | 1.01 s | 40.8% | -1.8% |
| Next.js | 5.64 s | 3.77 s | 33.2% | -7.7% |
| Nx | 4.30 s | 2.57 s | 40.2% | +22.1% |
| **Total** | **13.83 s** | **8.62 s** | **37.7%** | |

In a separate benchmark on the same repositories, two native scan workers cut total scan time by **10.8%** compared with one.

[Benchmark details and raw results](benchmarks/README.md) · [Earlier PMD CPD comparison](benchmarks/pmd-cpd-2026-11-18.json)

## Comparison

| | clone-alert | PMD CPD |
| --- | --- | --- |
| TS/JS/JSX/TSX | ✅ | ✅ |
| Vue `<template>` markup | ✅ | ➖ |
| Svelte markup | ✅ (Svelte 5+) | ➖ |
| Angular templates | ✅ | ➖ |
| CI baseline (fail only on new) | ✅ committed fingerprint file | ➖ |
| SARIF / GitHub Code Scanning | ✅ | ➖ |
| Report formats | text, xml, json, sarif, csv, markdown, ai, shields | text, xml, csv, vs |
| PMD CLI flags (`--file-list`, `--non-recursive`, `--skip-duplicate-files`, `--skip-lexical-errors`) | ✅ | ✅ |
| `.gitignore` aware | ✅ (on by default, prunes walk) | ➖ |
| Runtime | Node.js | JVM |

## Development

```sh
npm install
npm run build        # compile to dist/
npm test             # build + Vitest suite
npm run lint         # Biome + StopSlop + type-check
npm run compare:pmd -- /path/to/project --minimum-tokens 50
```

`npm run compare:pmd` runs PMD CPD, clone-alert, and jscpd on the same file tree and prints a JSON summary of time, peak RSS, duplicate counts, occurrences, and overlap. (jscpd is not a dependency; install it separately or pass `--jscpd <command>`.)

## FAQ

### Is clone-alert a PMD CPD alternative for JavaScript and TypeScript?

Yes. clone-alert supports PMD-style duplicate detection and XML reports for JavaScript and TypeScript. Its compatibility tests use PMD's own fixtures.

### Do I need Java or the JVM to run it?

No. clone-alert runs on **Node.js 22.13+**. Install it with `npm install --save-dev clone-alert` or run it once with `npx clone-alert`.

### How do I detect duplicate code in a TypeScript monorepo?

Point it at your packages and exclude generated code: `clone-alert --format json --files src,packages --exclude '**/generated/**'`. clone-alert scans recursively and honors `.gitignore`.

### How do I fail a CI build when duplicate code is found?

clone-alert fails CI **by default** — it exits with code `4` when duplication is found, just like PMD CPD. Run `clone-alert --minimum-tokens 50 --files src` in your pipeline, or use the [GitHub Action](#use-the-github-action) (`uses: BaryshevRS/clone-alert@v1`) to also upload SARIF to Code Scanning.

### Can I adopt it on a legacy project without a red CI on day one?

Yes — use a [baseline](#baseline-adopting-an-existing-project). Run `--update-baseline` once to accept today's clones, commit the file, then fail CI **only on new duplicates**. The baseline matches by content fingerprint, so accepted clones stay suppressed even when code moves or is reformatted.

### Does it give an LLM- or AI-agent-friendly report?

Yes — `--format ai` prints a compact, token-frugal listing (one `fileA:start-end ~ fileB:start-end` line per clone, no duplicated source) that you can hand to Claude Code, Cursor, Codex, or any LLM pipeline. See [AI-friendly reports](#ai-friendly-reports).

## License

[MIT](./LICENSE)
