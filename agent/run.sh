#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

for cmd in wt jq curl claude flock; do
  command -v "$cmd" >/dev/null || { echo "$cmd introuvable dans le PATH" >&2; exit 1; }
done

if [[ -z "${STAGE_HUNT_LOCKED:-}" ]]; then
  mkdir -p "$HOME/.cache"
  exec 9>"$HOME/.cache/stage-hunt.lock"
  flock -n 9 || { echo "passe déjà en cours" >&2; exit 0; }
fi

kind="${1:-}"
if [[ -z "$kind" ]]; then
  hour=$((10#$(date +%H)))
  if ((hour < 11)); then kind=matin
  elif ((hour < 16)); then kind=midi
  else kind=soir
  fi
fi

case "$kind" in
  matin) consigne="Passe du matin : collecte complète sur toutes les sources, en suivant CLAUDE.md." ;;
  midi) consigne="Passe de midi : uniquement les offres publiées depuis ce matin, en suivant CLAUDE.md." ;;
  soir) consigne="Passe du soir : vérifie les offres nouvelles expirées, puis résume la journée, en suivant CLAUDE.md." ;;
  manuel) consigne="Passe manuelle : collecte complète sur toutes les sources, en suivant CLAUDE.md." ;;
  *) echo "usage : run.sh [matin|midi|soir|manuel]" >&2; exit 2 ;;
esac

schema='{"type":"object","additionalProperties":false,"required":["status","summary","added","sources"],"properties":{"status":{"type":"string","enum":["ok","partiel","erreur"]},"summary":{"type":"string"},"added":{"type":"integer","minimum":0},"sources":{"type":"object","additionalProperties":{"type":"object","required":["seen","added"],"properties":{"seen":{"type":"integer","minimum":0},"added":{"type":"integer","minimum":0}}}}}}'

notify() {
  [[ -n "${DISCORD_WEBHOOK_URL:-}" ]] || return 0
  jq -n --arg c "$1" '{content: ($c | .[0:1900]), allowed_mentions: {parse: []}, flags: 4}' |
    curl -fsS -m 15 -K <(printf 'url = "%s"\n' "$DISCORD_WEBHOOK_URL") \
      -H 'Content-Type: application/json' --data-binary @- >/dev/null ||
    echo "discord : envoi impossible" >&2
}

run_id=$(wt runs start --kind "$kind" | jq -er '.id') || { notify "Veille $kind : ouverture du run impossible"; exit 1; }

fail() {
  trap - ERR TERM INT
  wt runs finish --id "$run_id" --status erreur --error "$1" >/dev/null || true
  notify "Veille $kind en erreur : $1"
  exit 1
}
trap 'fail "passe interrompue"' TERM INT
trap 'fail "erreur inattendue ligne $LINENO"' ERR

before=$(wt offers list --sort recent --limit 200 | jq '[.items[].id] | max // 0') || fail "lecture des offres impossible"
threshold=$(wt profile get | jq '.score_min_notification // 80') || fail "lecture du profil impossible"

errlog=$(mktemp)
trap 'rm -f "$errlog"' EXIT

mapfile -t tools < <(jq -r '.permissions.allow[]' .claude/settings.json)
[[ "$kind" == soir ]] && tools+=("Bash(wt offers expire *)")

rc=0
out=$(env -u DISCORD_WEBHOOK_URL -u CLAUDE_CODE_OAUTH_TOKEN -u ANTHROPIC_API_KEY claude -p "$consigne" \
  --output-format json \
  --json-schema "$schema" \
  --permission-mode dontAsk \
  --no-session-persistence \
  --allowedTools "${tools[@]}" 2>"$errlog") || rc=$?

if ((rc != 0)) || ! jq -e '.structured_output | type == "object"' >/dev/null 2>&1 <<<"$out"; then
  msg=$(jq -r '.result // empty' 2>/dev/null <<<"$out" | head -c 500 || true)
  [[ -n "$msg" ]] || msg=$(tail -c 500 "$errlog")
  fail "claude a échoué (code $rc) : ${msg:-sans message}"
fi

report=$(jq -c '.structured_output' <<<"$out")
status=$(jq -r '.status' <<<"$report")
summary=$(jq -r '.summary' <<<"$report")

wt runs finish --id "$run_id" --status "$status" --summary "$summary" \
  --sources "$(jq -c '.sources' <<<"$report")" --added "$(jq '.added' <<<"$report")" >/dev/null ||
  fail "fin du run refusée par l'API"
trap - ERR TERM INT

offers=$(wt offers list --status nouvelle --min-score "$threshold" --sort recent --limit 100 |
  jq -r --argjson before "$before" \
    'def clean: gsub("[][()<>`*_~|]"; ""); .items[] | select(.id > $before) | "• [\(.score)] \(.title | clean) · \(.company_name | clean)\(if .city then " (\(.city | clean))" else "" end) <\(.url)>"') || { echo "liste des offres impossible" >&2; offers=""; }

if [[ -n "$offers" || "$status" == erreur ]]; then
  notify "Veille $kind ($status) : $(jq -rn --arg s "$summary" '$s | gsub("[][()<>`*_~|]"; "")')"$'\n'"$offers"
fi
