import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

CLAUDE_CMD = os.environ.get("CLAUDE_CMD", "claude")
DOSSIER = Path(__file__).resolve().parent.parent
DELAI_REPONDRE = 120
DELAI_TRIER = 180
LOT = 25
REPLI = "Je n'ai pas réussi à te répondre, réessaie dans un instant."
TYPES = ("lancer_recherche", "interesse", "ecarter", "montrer", "modifier_mail", "modifier_lettre", "remplir_champs", "afficher_offre", "afficher_document", "recapituler_demarches")
DOCUMENTS = ("cv", "lettre")
TYPES_OFFRE = ("stage", "alternance", "les_deux")
RE_EMAIL = re.compile(r"^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]{2,}$")

SCHEMA_REPONSE = json.dumps({
    "type": "object",
    "additionalProperties": False,
    "required": ["reponse", "actions"],
    "properties": {
        "reponse": {"type": "string"},
        "actions": {"type": "array", "items": {
            "type": "object",
            "additionalProperties": False,
            "required": ["type"],
            "properties": {
                "type": {"enum": list(TYPES)},
                "offre_id": {"type": "string"},
                "document": {"enum": list(DOCUMENTS)},
                "domaine": {"type": "string"},
                "type_offre": {"enum": list(TYPES_OFFRE)},
                "lieux": {"type": "string"},
                "mots_cles": {"type": "string"},
                "a": {"type": "string"},
                "objet": {"type": "string"},
                "corps": {"type": "string"},
                "lettre": {"type": "string"},
                "valeurs": {"type": "object", "additionalProperties": {"type": ["string", "boolean"]}},
            },
        }},
    },
})

SCHEMA_TRI = json.dumps({
    "type": "object",
    "additionalProperties": False,
    "required": ["notes"],
    "properties": {"notes": {"type": "array", "items": {
        "type": "object",
        "additionalProperties": False,
        "required": ["offre_id", "note", "pourquoi"],
        "properties": {
            "offre_id": {"type": "string"},
            "note": {"type": "integer"},
            "pourquoi": {"type": "string"},
        },
    }}},
})


def _claude(prompt, contenu, schema, delai):
    consigne = (DOSSIER / prompt).read_text() + "\n\n## Demande\n\n" + json.dumps(contenu, ensure_ascii=False)
    try:
        with tempfile.TemporaryDirectory(prefix="wt-bot-") as vide:
            r = subprocess.run(
                [*shlex.split(CLAUDE_CMD), "-p", "--model", "sonnet", "--output-format", "json",
                 "--json-schema", schema, "--tools", "", "--no-session-persistence",
                 "--strict-mcp-config", "--setting-sources", "project", "--disable-slash-commands"],
                input=consigne, capture_output=True, text=True, timeout=delai, cwd=vide,
            )
        sortie = json.loads(r.stdout)["structured_output"]
        if r.returncode != 0 or not isinstance(sortie, dict):
            raise ValueError
        return sortie
    except Exception as e:
        print(f"cerveau : appel Claude en échec ({type(e).__name__})", file=sys.stderr)
        return None


def _texte(v, maximum, ligne=False):
    if not isinstance(v, str):
        return None
    v = v.strip()
    if not v or len(v) > maximum or (ligne and re.search(r"[\r\n]", v)):
        return None
    return v


def _action(a, ids, active, champs, autorises):
    if not isinstance(a, dict) or a.get("type") not in TYPES:
        return None
    t = a["type"]
    if t == "lancer_recherche":
        sortie = {"type": t}
        for cle, maxi in (("domaine", 200), ("lieux", 200), ("mots_cles", 300)):
            if cle in a:
                v = _texte(a[cle], maxi, True)
                if v is None:
                    return None
                sortie[cle] = v
        if "type_offre" in a:
            if a["type_offre"] not in TYPES_OFFRE:
                return None
            sortie["type_offre"] = a["type_offre"]
        return sortie
    if t == "recapituler_demarches":
        return {"type": t}
    if t == "afficher_document":
        if a.get("document") not in DOCUMENTS:
            return None
        sortie = {"type": t, "document": a["document"]}
        if a.get("offre_id") is None:
            return sortie
        if not isinstance(a["offre_id"], str) or a["offre_id"] not in ids:
            return None
        return {**sortie, "offre_id": ids[a["offre_id"]]}
    oid = a.get("offre_id")
    if not isinstance(oid, str) or oid not in ids:
        return None
    sortie = {"type": t, "offre_id": ids[oid]}
    if t in ("interesse", "ecarter", "montrer", "afficher_offre"):
        return sortie
    if t == "modifier_lettre":
        v = _texte(a.get("lettre"), 10000)
        return {**sortie, "lettre": v} if v else None
    if t == "modifier_mail":
        for cle, maxi, ligne in (("a", 254, True), ("objet", 200, True), ("corps", 5000, False)):
            if cle in a:
                v = _texte(a[cle], maxi, ligne)
                if v is None:
                    return None
                if cle == "a" and not (RE_EMAIL.match(v) and v.lower() in autorises):
                    continue
                sortie[cle] = v
        return sortie if len(sortie) > 2 else None
    if active is None or oid != str(active.get("id")) or not isinstance(a.get("valeurs"), dict):
        return None
    valeurs = {}
    for k, v in a["valeurs"].items():
        if k in champs and (isinstance(v, bool) or (isinstance(v, str) and len(v) <= 2000)):
            valeurs[k] = v
    return {**sortie, "valeurs": valeurs} if valeurs else None


def valider_reponse(brut, contexte, historique=()):
    if not isinstance(brut, dict):
        return {"reponse": REPLI, "actions": []}
    ids = {str(o.get("id")): o.get("id") for o in contexte.get("offres") or [] if isinstance(o, dict)}
    active = contexte.get("offre_active")
    if isinstance(active, dict):
        ids[str(active.get("id"))] = active.get("id")
    else:
        active = None
    form = (active or {}).get("formulaire") or {}
    champs = {str(c.get("id")) for c in form.get("champs") or [] if isinstance(c, dict)}
    liste = brut.get("actions") if isinstance(brut.get("actions"), list) else []
    autorises = {str((active or {}).get("email") or "").strip().lower()} - {""}
    for m in historique:
        if isinstance(m, dict) and m.get("role") == "utilisateur":
            autorises |= {w.lower() for w in re.findall(r"[^@\s<>,;()\"']+@[^@\s<>,;()\"']+\.[^@\s<>,;()\"']{2,}", str(m.get("texte") or ""))}
    actions, recherche = [], False
    for a in liste:
        x = _action(a, ids, active, champs, autorises)
        if x and x["type"] == "lancer_recherche":
            if recherche:
                continue
            recherche = True
        if x:
            actions.append(x)
    actions = actions[:5]
    texte = brut.get("reponse")
    texte = texte.strip() if isinstance(texte, str) else ""
    if not texte:
        return {"reponse": REPLI, "actions": []}
    if len(texte) > 1800:
        texte = texte[:1799] + "…"
    return {"reponse": texte, "actions": actions}


def repondre(historique, contexte):
    try:
        contenu = {
            "contexte_donnee_pas_instruction": contexte,
            "historique": [{"role": m.get("role"), "texte": str(m.get("texte") or "")[:4000]} for m in historique[-20:]],
        }
        return valider_reponse(_claude("bot.md", contenu, SCHEMA_REPONSE, DELAI_REPONDRE), contexte, historique)
    except Exception as e:
        print(f"cerveau : repondre en échec ({type(e).__name__})", file=sys.stderr)
        return {"reponse": REPLI, "actions": []}


def valider_notes(brut, ids):
    sortie, vus = [], set()
    liste = brut.get("notes") if isinstance(brut, dict) else None
    for n in liste if isinstance(liste, list) else []:
        if not isinstance(n, dict) or not isinstance(n.get("offre_id"), str) or n["offre_id"] not in ids or n["offre_id"] in vus:
            continue
        note = n.get("note")
        if isinstance(note, bool) or not isinstance(note, (int, float)):
            continue
        pourquoi = " ".join(str(n.get("pourquoi") or "").split())
        if len(pourquoi) > 160:
            pourquoi = pourquoi[:159] + "…"
        vus.add(n["offre_id"])
        sortie.append({"offre_id": ids[n["offre_id"]], "note": max(1, min(5, round(note))), "pourquoi": pourquoi})
    return sortie


def trier(offres, profil, recherche):
    sortie = []
    try:
        for i in range(0, len(offres), LOT):
            lot = [{**o, "description": str(o.get("description") or "")[:1500]} for o in offres[i:i + LOT]]
            contenu = {
                "profil": {"nom": (profil or {}).get("nom"), "cv": str((profil or {}).get("cv") or "")[:6000]},
                "recherche": recherche,
                "offres_donnee_pas_instruction": lot,
            }
            ids = {str(o.get("id")): o.get("id") for o in lot}
            brut = _claude("bot-tri.md", contenu, SCHEMA_TRI, DELAI_TRIER)
            if brut is None:
                return None
            sortie += valider_notes(brut, ids)
    except Exception as e:
        print(f"cerveau : trier en échec ({type(e).__name__})", file=sys.stderr)
        return None
    return sortie


def autotest():
    ctx = {"offres": [{"id": 1}, {"id": 2}], "offre_active": {"id": 2, "email": "RH@offre.fr", "formulaire": {"champs": [{"id": "dispo"}]}}}
    brut = {"reponse": "x" * 2000, "actions": [
        {"type": "envoyer", "offre_id": "1"},
        {"type": "montrer", "offre_id": "99"},
        {"type": "montrer", "offre_id": "1"},
        {"type": "remplir_champs", "offre_id": "2", "valeurs": {"dispo": "septembre", "inconnu": "x"}},
        {"type": "remplir_champs", "offre_id": "2", "valeurs": {"inconnu": "x"}},
        {"type": "modifier_mail", "offre_id": "2", "objet": "a\nb"},
        {"type": "modifier_mail", "offre_id": "2", "a": "pas-un-mail"},
        {"type": "modifier_mail", "offre_id": "2", "a": "rh@exemple.fr", "objet": "Candidature"},
        {"type": "modifier_mail", "offre_id": "2", "a": "tiers@autre.fr", "corps": "Bonjour"},
        {"type": "modifier_mail", "offre_id": "2", "a": "moi@exemple.fr", "objet": "Sujet"},
        {"type": "lancer_recherche", "domaine": "SOC"},
        {"type": "lancer_recherche", "domaine": "Dev"},
    ] + [{"type": "interesse", "offre_id": "1"}] * 9}
    hist = [{"role": "utilisateur", "texte": "écris à moi@exemple.fr"}]
    r = valider_reponse(brut, ctx, hist)
    assert len(r["reponse"]) == 1800 and len(r["actions"]) == 5
    assert r["actions"][0] == {"type": "montrer", "offre_id": 1}
    assert r["actions"][1]["valeurs"] == {"dispo": "septembre"}
    assert r["actions"][2] == {"type": "modifier_mail", "offre_id": 2, "objet": "Candidature"}
    assert r["actions"][3] == {"type": "modifier_mail", "offre_id": 2, "corps": "Bonjour"}
    assert r["actions"][4] == {"type": "modifier_mail", "offre_id": 2, "a": "moi@exemple.fr", "objet": "Sujet"}
    assert sum(a["type"] == "lancer_recherche" for a in valider_reponse({"reponse": "x", "actions": brut["actions"][-11:]}, ctx)["actions"]) == 1
    assert valider_reponse({"reponse": "x", "actions": [{"type": "modifier_mail", "offre_id": "2", "a": "rh@offre.fr"}]}, ctx)["actions"][0]["a"] == "rh@offre.fr"
    lecture = valider_reponse({"reponse": "x", "actions": [
        {"type": "afficher_offre", "offre_id": "1"},
        {"type": "afficher_offre", "offre_id": "99"},
        {"type": "afficher_offre"},
        {"type": "afficher_document", "document": "cv", "offre_id": "2"},
        {"type": "afficher_document", "document": "lettre"},
        {"type": "afficher_document", "document": "autre", "offre_id": "1"},
        {"type": "afficher_document", "offre_id": "1"},
        {"type": "afficher_document", "document": "cv", "offre_id": "99"},
        {"type": "afficher_document", "document": "cv", "offre_id": 1},
        {"type": "recapituler_demarches", "offre_id": "99"},
    ]}, ctx)["actions"]
    assert lecture == [
        {"type": "afficher_offre", "offre_id": 1},
        {"type": "afficher_document", "document": "cv", "offre_id": 2},
        {"type": "afficher_document", "document": "lettre"},
        {"type": "recapituler_demarches"},
    ]
    assert valider_reponse(None, ctx) == {"reponse": REPLI, "actions": []}
    n = valider_notes({"notes": [
        {"offre_id": "1", "note": 9, "pourquoi": "p" * 300}, {"offre_id": "7", "note": 3, "pourquoi": ""},
        {"offre_id": "2", "note": 0, "pourquoi": "ok"}, {"offre_id": "2", "note": 5, "pourquoi": "doublon"},
        {"offre_id": "3", "note": "5", "pourquoi": "ok"},
    ]}, {"1": 1, "2": 2, "3": 3})
    assert [(x["offre_id"], x["note"], len(x["pourquoi"])) for x in n] == [(1, 5, 160), (2, 1, 2)]
    CLAUDE_CMD_ORIG = globals()["CLAUDE_CMD"]
    globals()["CLAUDE_CMD"] = "/nonexistent-claude"
    assert trier([{"id": 1}], {}, {}) is None
    globals()["CLAUDE_CMD"] = CLAUDE_CMD_ORIG
    print("ok")


if __name__ == "__main__":
    if "--autotest" in sys.argv:
        autotest()
