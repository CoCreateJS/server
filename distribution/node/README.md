# CoCreate Node runtime

`node-v26.15.0-cocreate.1-linux-x64.tar.gz` is the current packaged CoCreate Node.js runtime for Linux x64, built from the pinned Node.js v26.15.0 source with native QUIC enabled.

Verify the archive before use:

```sh
sha256sum --check node-v26.15.0-cocreate.1-linux-x64.tar.gz.sha256
```

This is the single runtime package reserved for future CoCreate Server builds. When the runtime changes, replace the archive and its checksum together, and update this note. The archive contains the Node executable, runtime manifest, and upstream license files.
