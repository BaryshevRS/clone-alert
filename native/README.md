# Native npm releases

The main `clone-alert` package lists six optional packages in the
`@clone-alert` npm scope. Each package ships one Node-API addon and declares
the platform and architecture it supports. Linux packages declare glibc.
The native addon is built and packaged in GitHub Actions. npm installs the
matching addon without compiling it.
The addon uses the tsrs `plain-ptrs` feature so it can share an address space
with Node without reserving a fixed arena range.

[`scanner.rs`](scanner.rs) tokenizes source text with tsrs, and
[`core.rs`](core.rs) finds matching token sequences. [`Cargo.toml`](Cargo.toml)
builds them into a single static library with the `combined-addon` feature.
[`binding.gyp`](binding.gyp) links that library into the Node-API addon.

[`angular.rs`](angular.rs) uses `tsrs_parser` to extract string literals from
Angular `@Component` decorators. The addon returns the decoded text and UTF-16
offset to the existing Angular template tokenizer. The CLI uses the TypeScript
extractor when the addon is unavailable or the native parse has diagnostics.

[Native npm packages](../.github/workflows/native-pack.yml) builds and tests
tarballs on Windows x64 and ARM64, Mac x64 and ARM64, and glibc Linux x64 and
ARM64. It checks the addon without TypeScript on Node 24 and Node 22.13 and
compares its exact and Type II reports with the TypeScript fallback in a separate
install without the addon.

[The release workflow](../.github/workflows/release-please.yml) builds at
the Release Please tag. It publishes the native packages first and
`clone-alert` under `next` second. Once the registry install passes, it
sets `latest` and updates the GitHub Action's major tag. A manual dispatch
with the same release tag resumes publication if needed.

For the first release, run the native packaging workflow on the release
branch. Stage the six resulting archives in npm from an authenticated npm
session and approve them. Then configure npm Trusted Publishing for each
new package. Allow direct publishes from `BaryshevRS/clone-alert`,
workflow `release-please.yml`. Merge the release PR to publish the main
package.
Enable both direct publishing and dist-tag management for the main package's
trusted publisher. Subsequent releases use Trusted Publishing for all packages.
