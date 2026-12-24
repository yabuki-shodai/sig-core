#!/bin/sh
set -eu

tsc --noEmit
set -- \
  wallet-sign=src/handlers/wallet/sign-handler.ts \
  wallet-create=src/handlers/wallet/create-handler.ts \
  wallet-key-info=src/handlers/wallet/key-info-handler.ts \
  wallet-get=src/handlers/wallet/get-handler.ts
esbuild "$@" --bundle --platform=node --target=node24 --format=cjs --outdir=dist/lambda

# Keep the deployment hash stable across builds of the same source.
export TZ=UTC
for entry in "$@"; do
  bundle="dist/lambda/${entry%%=*}.js"
  touch -t 200001010000 "$bundle"
  zip -q -X -j - "$bundle" > "${bundle%.js}.zip"
done
