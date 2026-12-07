#!/bin/bash
ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR/website"
export DB_PATH="$ROOT_DIR/website/stats.db"
export IP_HASH_SALT="00000000000000000000000000000000"
node server.js