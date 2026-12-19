# Native npm releases

The main `clone-alert` package lists six optional packages in the
`@baryshevrs` npm scope. Each package ships one Node-API addon and declares
the platform and architecture it supports. Linux packages declare glibc.
The native addon is built and packaged in GitHub Actions. npm installs the
matching addon without compiling it.
The addon uses the tsrs `plain-ptrs` feature so it can share an address space
with Node without reserving a fixed arena range.

[Native npm packages](../.github/workflows/native-pack.yml) builds and tests
tarballs on Windows x64 and ARM64, Mac x64 and ARM64, and glibc Linux x64 and
ARM64. It checks Node 24, Node 22.13, installation without the optional addon,
and report equality for exact and Type II matches.

[The release workflow](../.github/workflows/release-please.yml) builds at
the Release Please tag. It publishes the native packages first and
`clone-alert` under `next` second. Once the registry install passes, it
sets `latest` and updates the GitHub Action's major tag. A manual dispatch
with the same release tag resumes publication if needed.

For the first release, configure a granular staging token for the
`@baryshevrs` scope in the GitHub secret `NPM_BOOTSTRAP_TOKEN`. Dispatch the
release workflow with the release tag and `bootstrap` enabled. Review and
approve the six staged packages in npm. For each new package, configure npm
Trusted Publishing to allow direct publishes from
`BaryshevRS/clone-alert`, workflow `release-please.yml`. Dispatch the same
tag with `bootstrap` disabled to verify and publish the main package.
Enable both direct publishing and dist-tag management for the main package's
trusted publisher. Subsequent releases use Trusted Publishing for all packages.
