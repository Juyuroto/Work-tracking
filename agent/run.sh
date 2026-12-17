#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

WT_URL="${WT_URL:-http://127.0.0.1:8000}"

for cmd in jq curl claude flock; do
  command -v "$cmd" >/dev/null || { echo "$cmd introuvable dans le PATH" >&2; exit 1; }
done

if [[ -z "${STAGE_HUNT_LOCKED:-}" ]]; then
  mkdir -p "$HOME/.cache"
  exec 9>"$HOME/.cache/stage-hunt.lock"
  flock -n 9 || { echo "passe déjà en cours" >&2; exit 0; }
fi

envoyer() {
  curl -fsS -m 60 -H 'Content-Type: application/json' --data-binary @- "$WT_URL/api/agent/passe"
}

echec() {
  jq -n --arg r "$1" '{statut: "erreur", resume: ($r | .[0:1000]), offres: []}' | envoyer >/dev/null || true
  echo "$1" >&2
  exit 1
}
trap 'kill "${pid:-}" 2>/dev/null || true; echec "Passe interrompue."' TERM INT

recherche=$(curl -fsS -m 15 "$WT_URL/api/recherche" | jq -c '{domaine, type, lieux, mots_cles}') ||
  { echo "API injoignable sur $WT_URL" >&2; exit 1; }
jq -e '.domaine | test("\\S")' >/dev/null <<<"$recherche" || echec "Aucun domaine renseigné dans l'app."
connues=$(curl -fsS -m 30 "$WT_URL/api/offres" | jq -c '[.[:300][] | .url, (.autres_liens // [])[].url]') || echec "Lecture des offres impossible."

FILTRE_PARAMETRES='{
  sources: ([(.sources // [
    {nom: "France Travail", url: "francetravail.fr", active: true},
    {nom: "APEC", url: "apec.fr", active: true},
    {nom: "Welcome to the Jungle", url: "welcometothejungle.com", active: true},
    {nom: "HelloWork", url: "hellowork.com", active: true},
    {nom: "Jobteaser", url: "jobteaser.com", active: true},
    {nom: "La bonne alternance", url: "labonnealternance.apprentissage.beta.gouv.fr", active: true}
  ])[] | select(.active) | {nom, url}] + [(.sites_carrieres // [])[] | select(.active) | {nom, url}] | unique_by(.url)),
  sources_exclues: (.sources_exclues // ["linkedin.com", "indeed.com", "indeed.fr"]),
  recherche_large: (if .recherche_large == null then true else .recherche_large end)
}'
parametres=$(curl -fsS -m 15 "$WT_URL/api/parametres" 2>/dev/null | jq -c "$FILTRE_PARAMETRES" 2>/dev/null) ||
  parametres=$(jq -nc "{} | $FILTRE_PARAMETRES")
recherche=$(jq -c --argjson p "$parametres" '. + $p' <<<"$recherche")

consigne=$(jq -rn --argjson r "$recherche" --argjson u "$connues" \
  '"Fais une passe de veille en suivant CLAUDE.md.\n\nRecherche :\n\($r)\n\nURL déjà connues, à ne pas renvoyer :\n\($u)"')

schema='{"type":"object","additionalProperties":false,"required":["statut","resume","offres"],"properties":{"statut":{"type":"string","enum":["ok","partiel","erreur"]},"resume":{"type":"string"},"offres":{"type":"array","maxItems":100,"items":{"type":"object","additionalProperties":false,"required":["url","titre","entreprise","type","lieu","teletravail","description","source","publiee_le","email"],"properties":{"url":{"type":"string"},"titre":{"type":"string"},"entreprise":{"type":"string"},"type":{"type":"string","enum":["stage","alternance"]},"lieu":{"type":"string"},"teletravail":{"type":"string","enum":["","non","partiel","total"]},"description":{"type":"string"},"source":{"type":"string"},"publiee_le":{"type":["string","null"]},"email":{"type":"string"}}}}}}'

errlog=$(mktemp)
sortie=$(mktemp)
trap 'rm -f "$errlog" "$sortie"' EXIT

claude -p "$consigne" \
  --output-format json \
  --json-schema "$schema" \
  --permission-mode dontAsk \
  --no-session-persistence \
  --allowedTools WebSearch WebFetch >"$sortie" 2>"$errlog" 9>&- &
pid=$!

while kill -0 "$pid" 2>/dev/null; do
  sleep 10 9>&- &
  wait $!
  if [[ $(curl -fsS -m 10 "$WT_URL/api/agent/annulation" 2>/dev/null | jq -r '.annulee' 2>/dev/null) == true ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
    jq -n '{statut: "annulee", resume: "Passe annulée depuis l'"'"'app.", offres: []}' | envoyer >/dev/null || echec "Annulation non enregistrée par l'API."
    echo "Passe annulée depuis l'app."
    exit 0
  fi
done

rc=0
wait "$pid" || rc=$?
out=$(<"$sortie")

if ((rc != 0)) || ! jq -e '.structured_output | type == "object"' >/dev/null 2>&1 <<<"$out"; then
  msg=$(jq -r '.result // empty' 2>/dev/null <<<"$out" | head -c 500 || true)
  [[ -n "$msg" ]] || msg=$(tail -c 500 "$errlog")
  echec "Claude a échoué (code $rc) : ${msg:-sans message}"
fi

jq -c '.structured_output' <<<"$out" | envoyer || echec "Offres refusées par l'API."
echo
