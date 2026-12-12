#!/usr/bin/env bash
set -euo pipefail

# Install the pinned experimental QUIC runtime from CoCreateJS/nodejs.
NODE_VERSION="v26.15.0"
NODE_SOURCE_COMMIT="d818f1a89471e73fe9d139b743784b7a9d24224c"
RELEASE_TAG="${NODE_VERSION}-quic"
INSTALL_ROOT="${1:-/opt/cocreate-node}"

case "$(uname -m)" in
    x86_64|amd64) NODE_ARCH=x64 ;;
    aarch64|arm64)
        echo "The pinned QUIC release ${RELEASE_TAG} currently has no ARM64 asset." >&2
        exit 1
        ;;
    *) echo "Unsupported Node.js host architecture: $(uname -m)" >&2; exit 1 ;;
esac

ASSET="node-${NODE_VERSION}-linux-${NODE_ARCH}.tar.gz"
BASE="https://github.com/CoCreateJS/nodejs/releases/download/${RELEASE_TAG}/${ASSET}"
STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT
curl --fail --location --retry 3 --proto '=https' --proto-redir '=https' "${BASE}" -o "${STAGING}/${ASSET}"
curl --fail --location --retry 3 --proto '=https' --proto-redir '=https' "${BASE}.sha256" -o "${STAGING}/${ASSET}.sha256"
(cd "${STAGING}" && sha256sum --check "${ASSET}.sha256")
mkdir "${STAGING}/unpacked"
tar -xzf "${STAGING}/${ASSET}" -C "${STAGING}/unpacked"

python3 - "${STAGING}/unpacked/runtime-manifest.json" "${NODE_VERSION}" "${NODE_ARCH}" "${NODE_SOURCE_COMMIT}" <<'PY'
import json, sys
manifest = json.load(open(sys.argv[1]))
version, arch, source = sys.argv[2:]
assert manifest['upstreamVersion'] == version.removeprefix('v'), 'Node version mismatch'
assert manifest['target']['os'] == 'linux' and manifest['target']['architecture'] == arch, 'architecture mismatch'
assert manifest['upstreamSourceCommit'] == source, 'upstream source revision mismatch'
assert manifest['build']['nativeQuic'] is True and '--experimental-quic' in manifest['build']['configureFlags'], 'binary was not configured with experimental QUIC'
assert manifest['runtime']['quicAvailable'] is True and '--experimental-quic' in manifest['runtime']['requiredFlags'], 'QUIC runtime metadata missing'
assert manifest['executable']['file'] == 'bin/node', 'unexpected executable path'
PY

NODE="${STAGING}/unpacked/bin/node"
test -x "${NODE}"
[[ "$("${NODE}" --version)" == "${NODE_VERSION}" ]]
[[ "$("${NODE}" --experimental-quic -p 'process.arch')" == "${NODE_ARCH}" ]]
"${NODE}" --experimental-quic --input-type=module -e "if (!process.features.quic) process.exit(1); await import('node:quic')"

install -d -m 755 "${INSTALL_ROOT}/${NODE_VERSION}"
cp -a "${STAGING}/unpacked/." "${INSTALL_ROOT}/${NODE_VERSION}/"
ln -sfn "${NODE_VERSION}" "${INSTALL_ROOT}/current"
echo "Installed verified Node ${NODE_VERSION} (${NODE_ARCH}, experimental QUIC) at ${INSTALL_ROOT}/current"
