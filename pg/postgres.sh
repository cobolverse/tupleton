#!/bin/bash
# bin/postgres: PostgreSQL compiled to COBOL, where initdb expects to find postgres.
# The COBOL program sees one directory, this root, as "/" (COBOLC_ROOT=1): /bin, /share
# and /data. initdb names the data directory by its full path in PGDATA; here it is /data.
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
export PGDATA=/data COBOLC_ROOT=1 COBOLC_ENV="PGDATA TZ PGTZ LC_ALL LANG"
args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -D) args+=(-D /data); shift 2 ;;
    *) args+=("$1"); shift ;;
  esac
done
exec -a /bin/postgres "$root/bin/postgres.cobol" "${args[@]}"
