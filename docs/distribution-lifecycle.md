# Application distribution

CoCreate Server builds and distributes its JavaScript application. It does not build, commit, bundle, or release Node.js binaries. The application bundle contains JavaScript and metadata and is architecture-neutral; the Node.js runtime is installed separately from the pinned CoCreateJS/nodejs release.

Run `yarn package:application` to build the bundle, verify its source and file hashes, package `dist/cocreate-server-application.tar.gz`, and write a SHA-256 sidecar. Run `yarn install:node-runtime` to install the currently pinned experimental QUIC runtime for the host architecture. The published Node release currently contains Linux x64 only; ARM64 installation remains unavailable until its QUIC runtime is built and released.

Host startup downloads only the application archive from its application URL, then runs the bundled runtime installer. That installer downloads the explicit Node.js version and architecture asset directly from `CoCreateJS/nodejs/releases`, checks the published SHA-256 sidecar and runtime manifest, and verifies Node version, architecture, and QUIC support before installation.
