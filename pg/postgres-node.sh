#!/bin/bash
# bin/postgres: PostgreSQL compiled to COBOL and then to WebAssembly, run by node under the page's
# own WASI (tools/pgrun.mjs), where initdb expects to find postgres. The program sees this root
# as "/": /bin, /share and /data, so the data directory initdb names is /data here.
root="$(cd "$(dirname "$0")/.." && pwd)"
args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -D) args+=(-D /data); shift 2 ;;
    *) args+=("$1"); shift ;;
  esac
done
exec node --stack-size=4000 "@PGRUN@" "$root" "$root/bin/tupleton.wasm" "${args[@]}"
