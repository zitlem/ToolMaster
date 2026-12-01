#!/bin/sh
# Get the newest version, test it, and restart the server.
cd "$(dirname "$0")" || exit 1
exec node scripts/update.js "$@"
