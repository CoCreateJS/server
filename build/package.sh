#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${ROOT}/dist/server"
ARCHIVE="${ROOT}/dist/cocreate-server.tar.gz"

if [[ ! -f "${APP_DIR}/index.js" || ! -f "${APP_DIR}/install/startup.js" || ! -f "${APP_DIR}/package.json" ]]; then
    echo "Missing application bundle or startup files. Run the application build first." >&2
    exit 1
fi
mkdir -p "${ROOT}/dist"
tar -czf "${ARCHIVE}" -C "${APP_DIR}" .
(cd "${ROOT}/dist" && sha256sum "$(basename "${ARCHIVE}")" > "$(basename "${ARCHIVE}").sha256")
echo "Packaged architecture-neutral application: ${ARCHIVE}"
