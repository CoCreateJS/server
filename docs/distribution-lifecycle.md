# Distribution lifecycle

The `dev` distribution is the only build source for test and production. A release is built and packaged on `dev`, then promoted unchanged through `test` to `main`.

## Development build

Compile and bundle the Server runtime from the development source with `yarn build:dev`. The development workflow verifies the committed `dist/node` files, then packages the Linux x86_64 and ARM64 archives. It records each archive's byte count and SHA-256 in `runtime-manifest.json` and publishes the archives to `dev-latest`.

A source or dependency change requires a new development build. Test and production do not install dependencies, run Webpack, invoke the package scripts, or generate tar archives.

The local `release:dev` helper may publish a dated development snapshot for inspection. It does not update `dev-latest`; that promotable channel has one writer, the `dev-bundle` workflow.

## Promotion

- `test` downloads the archives and manifest from `dev-latest`, checks their checksums and source ancestry, and copies those archive bytes to `test-latest`.
- The `main` workflow validates and snapshots the tested archives before Semantic Release runs. Semantic Release supplies the final version and tag. The production promotion copies the snapshot archive bytes and puts the version in the external release asset filenames and manifest.
- Promotion verifies both local copies and the uploaded GitHub release assets against the original SHA-256 and byte counts. Sidecar checksum filenames change when archive filenames change; archive bytes do not.

The source channel is recorded in `promoted_from` and `promoted_to`. Promotion fails if test does not receive the development build or production does not receive the test promotion. A new build starts at `dev`; downstream stages never repair or rebuild an archive.
