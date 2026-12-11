#!/usr/bin/env bash
set -euo pipefail
umask 077

key="$RUNNER_TEMP/core-private.pem"
encrypted="$RUNNER_TEMP/core-credential.bin"
trap 'rm -f "$key" "$encrypted"' EXIT
ref="refs/heads/ctgc-core-handoff/${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
echo 'Esperando la credencial cifrada para esta ejecución.'
for ((attempt = 0; attempt < 45; attempt++)); do
  if git ls-remote --exit-code origin "$ref" >/dev/null; then
    git fetch --quiet --no-tags --depth=1 origin "$ref"
    git show FETCH_HEAD:credential.sealed > "$encrypted"
    break
  fi
  sleep 5
done
if [[ ! -s "$encrypted" ]] || [[ "$(wc -c < "$encrypted")" -ne 384 ]]; then
  echo 'La ejecución no recibió una credencial RSA válida.' >&2
  exit 1
fi

token="$(openssl pkeyutl -decrypt -inkey "$key" -in "$encrypted" \
  -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)"
if [[ ! "$token" =~ ^[a-f0-9]{64}$ ]]; then
  echo 'La credencial temporal tiene formato inválido.' >&2
  exit 1
fi
rm -f "$key" "$encrypted"
echo "::add-mask::$token"
export CTGC_ENTITY_TOKEN="$token"
node scripts/core-preflight.mjs
node scripts/core-reference-import.mjs --apply
node scripts/core-reference-import.mjs --apply
