#!/bin/sh
# Only needed for clients that require the legacy REST port.
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
    exec node bridge/server.js
fi
exec docker compose up --build
