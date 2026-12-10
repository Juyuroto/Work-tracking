#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

for cmd in wt jq flock; do
  command -v "$cmd" >/dev/null || { echo "$cmd introuvable dans le PATH" >&2; exit 1; }
done

mkdir -p "$HOME/.cache"
exec 9>"$HOME/.cache/stage-hunt.lock"
flock -n 9 || exit 0

claimed=$(wt runs claim-request | jq -r '.claimed') || { echo "lecture des demandes impossible" >&2; exit 1; }
[[ "$claimed" == true ]] || exit 0

STAGE_HUNT_LOCKED=1 exec ./run.sh manuel
