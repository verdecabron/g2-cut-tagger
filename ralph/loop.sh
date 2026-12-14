#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
exec node tools/ralph-loop.mjs "$@"
