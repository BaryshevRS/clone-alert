# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.2.1](https://github.com/BaryshevRS/clone-alert/compare/v2.2.0...v2.2.1) (2026-12-24)


### Bug Fixes

* install TypeScript fallback dependency ([7bfb755](https://github.com/BaryshevRS/clone-alert/commit/7bfb7551322198ae19738c3bd83e18904c60b776))
* wait for npm package processing ([38fe780](https://github.com/BaryshevRS/clone-alert/commit/38fe780aa6f2ab9ac7566b59a8740272fd3ff45c))

## [2.2.0](https://github.com/BaryshevRS/clone-alert/compare/v2.1.0...v2.2.0) (2026-12-20)


### Features

* speed up duplicate scans and support more languages ([44903f9](https://github.com/BaryshevRS/clone-alert/commit/44903f9e3ccbffded0518631e101a69e6ca8b6e0))


### Bug Fixes

* pass release checks and run them before push ([2fc8204](https://github.com/BaryshevRS/clone-alert/commit/2fc820468860eec2585519a8b9560d835c6bd274))

## [2.1.0](https://github.com/BaryshevRS/clone-alert/compare/v2.0.0...v2.1.0) (2026-12-19)


### Features

* ship native scanner and match engine on npm ([e116c20](https://github.com/BaryshevRS/clone-alert/commit/e116c201595117539c8adf798f8edee2a4413669))


### Bug Fixes

* publish native packages under clone-alert scope ([66024d1](https://github.com/BaryshevRS/clone-alert/commit/66024d17a553638dc04e867b6fc54109e83ef19b))

## [2.0.0](https://github.com/BaryshevRS/clone-alert/compare/v1.1.5...v2.0.0) (2026-11-19)


### ⚠ BREAKING CHANGES

* clone-alert now requires Node.js 22.13 or later.

### Features

* upgrade the TypeScript scanner ([2b3f12e](https://github.com/BaryshevRS/clone-alert/commit/2b3f12ebfcbb5ffc9c895fb6dceaf95d0be5e986))

## [1.1.5](https://github.com/BaryshevRS/clone-alert/compare/v1.1.4...v1.1.5) (2026-08-05)


### Bug Fixes

* install pnpm before setup-node cache ([268f90f](https://github.com/BaryshevRS/clone-alert/commit/268f90f066490042480ebd4200f4a099844df3e1))

## [1.1.4](https://github.com/BaryshevRS/clone-alert/compare/v1.1.3...v1.1.4) (2026-07-15)


### Bug Fixes

* **cli:** respect stdout backpressure ([2f264fd](https://github.com/BaryshevRS/clone-alert/commit/2f264fdddef8bab4353aa8e04df97b39b6d49bc5))


### Performance Improvements

* **core:** linear-memory match collection, streamed reports ([63a0594](https://github.com/BaryshevRS/clone-alert/commit/63a05943b988857b7c9e4097567b232e9cb82035))

## [1.1.3](https://github.com/BaryshevRS/clone-alert/compare/v1.1.2...v1.1.3) (2026-06-28)


### Continuous Integration

* drop registry-url so npm uses OIDC instead of a placeholder token ([5b9f0f1](https://github.com/BaryshevRS/clone-alert/commit/5b9f0f1f85282124323005ded697cfdf76613b4d))

## [1.1.2](https://github.com/BaryshevRS/clone-alert/compare/v1.1.1...v1.1.2) (2026-06-28)


### Continuous Integration

* use setup-node v6 so npm OIDC trusted publishing activates ([999582c](https://github.com/BaryshevRS/clone-alert/commit/999582c8199abb7e51e63e08ff9b8d7240602c82))

## [1.1.1](https://github.com/BaryshevRS/clone-alert/compare/v1.1.0...v1.1.1) (2026-06-28)


### Continuous Integration

* publish on Node 24 so npm OIDC trusted publishing works ([2ba8709](https://github.com/BaryshevRS/clone-alert/commit/2ba870981fc5d0ff90fe41588a48c159db2d095b))

## [1.1.0](https://github.com/BaryshevRS/clone-alert/compare/v1.0.1...v1.1.0) (2026-06-28)


### Features

* **cli:** add JSON config file support (clone-alert.config.json) ([8f2d703](https://github.com/BaryshevRS/clone-alert/commit/8f2d7039ccf8c46ffbdb94e86d426c2235b75d88))

## [1.0.0] - 2026-06-27

First stable release. The public API (the `Cpd` class) and the CLI flags are now
considered stable and follow Semantic Versioning.

### Added

- Official **GitHub Marketplace Action** (`uses: BaryshevRS/clone-alert@v1`): a
  composite action that runs the detector, uploads a SARIF report to GitHub Code
  Scanning (annotations appear inline in the PR diff), and fails the job on
  duplicates. Inputs for `paths`, `minimum-tokens`, `extensions`, `exclude`, and
  `fail-on-violation`.
- CI infrastructure: lint + test workflow, a workflow that publishes the live
  duplication badge to `main`, and a code-scanning workflow that dogfoods the
  action on this repo.

## [0.4.0] - 2026-06-25

### Added

- `--baseline <path>` / `--update-baseline`: suppress already-accepted clones and
  fail only on newly introduced ones. Matching is by content fingerprint, so
  accepted duplications stay suppressed even after the code moves.
- `--format sarif`: SARIF 2.1.0 reporter for GitHub Code Scanning
  (`github/codeql-action/upload-sarif`), one result per duplication with the
  other occurrences as related locations.
- `--format markdown`: fenced-code report that embeds each duplicated fragment;
  `xml` and `json` now embed the duplicated code too (PMD's `<codefragment>` and
  a jscpd-style `fragment` field).
- `--format ai`: compact, token-frugal listing of duplications for LLM pipelines.
- `--format shields`: prints a [shields.io endpoint](https://shields.io/badges/endpoint-badge)
  JSON for a duplication badge, with a color scale tuned to reward near-zero
  duplication. Dogfooded in the README via a live endpoint badge.
- Duplication summary footer (`N clones · X% duplicated lines`) on `text` and
  `ai` output.
- `--gitignore` (on by default) skips files ignored by `.gitignore` within the
  git repo; `--no-gitignore` scans them anyway.
- PMD-parity CLI flags, including `--minimum-tile-size` (alias for
  `--minimum-tokens`), `--exclude`, `--non-recursive`, `--file-list`,
  `--skip-duplicate-files`, and `--skip-lexical-errors`.

### Changed

- `--fail-on-violation` is now the default: clone-alert exits with code `4` when
  duplications are found. Use `--no-fail-on-violation` to always exit `0`.

### Performance

- Inlined `matchEnded` into the hot scan loop in the core match engine
  (byte-identical output).

### Docs

- Refreshed benchmark numbers (10–27× faster than PMD, 1.3–2.6× less memory).
