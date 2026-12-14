#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

WT_URL="${WT_URL:-http://127.0.0.1:8000}"

for cmd in jq curl flock; do
  command -v "$cmd" >/dev/null || { echo "$cmd introuvable dans le PATH" >&2; exit 1; }
done

mkdir -p "$HOME/.cache"
exec 9>"$HOME/.cache/stage-hunt.lock"
flock -n 9 || exit 0

demandee=$(curl -fsS -m 15 -X POST "$WT_URL/api/agent/demande" | jq -r '.demandee') ||
  { echo "API injoignable sur $WT_URL" >&2; exit 1; }
[[ "$demandee" == true ]] || exit 0

STAGE_HUNT_LOCKED=1 exec ./run.sh
