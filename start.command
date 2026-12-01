#!/bin/sh
# Start Tool Master (Linux and macOS). Options are passed on, e.g. ./start.sh --port 9000
cd "$(dirname "$0")" || exit 1
exec node toolmaster.js "$@"
