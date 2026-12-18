import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import urllib.parse
from pathlib import Path

CLAUDE_CMD = os.environ.get("CLAUDE_CMD", "claude")
DOSSIER = Path(__file__).resolve().parent.parent
DELAI_REPONDRE = 120
DELAI_TRIER = 180
DELAI_LIRE = 300
OUTILS_WEB = "WebSearch,WebFetch"
LOT = 25
REPLI = "Je n'ai pas réussi à te répondre, réessaie dans un instant."
TYPES = ("lancer_recherche", "interesse", "ecarter", "montrer", "modifier_mail", "modifier_lettre", "remplir_champs", "afficher_offre", "afficher_document", "recapituler_demarches", "ajouter_offre")
DOCUMENTS = ("cv", "lettre")
TYPES_OFFRE = ("stage", "alternance", "les_deux")
TELETRAVAIL = ("", "non", "partiel", "total")
RE_LIEN = re.compile(r"https?://[^\s<>\"']+", re.I)
JOB_BOARDS = ("hellowork.com", "wizbii.com", "welcometothejungle.com", "jobteaser.com", "indeed.com", "indeed.fr", "linkedin.com", "apec.fr",
              "francetravail.fr", "pole-emploi.fr", "glassdoor.fr", "glassdoor.com", "meteojob.com", "jobijoba.com", "jooble.org", "monster.fr",
              "cadremploi.fr", "stage.fr", "studentjob.fr", "optioncarriere.com", "talent.com", "freehire.me", "pagesjaunes.fr", "societe.com",
              "facebook.com", "instagram.com", "x.com", "twitter.com")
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
                "url": {"type": "string"},
                "entreprise": {"type": "string"},
                "spontanee": {"type": "boolean"},
            },
        }},
    },
})

SCHEMA_OFFRE = json.dumps({
    "type": "object",
    "additionalProperties": False,
    "required": ["trouvee", "raison", "url", "titre", "entreprise", "lieu", "type", "teletravail", "description", "email"],
    "properties": {
        "trouvee": {"type": "boolean"},
        "raison": {"type": "string"},
        "url": {"type": "string"},
        "titre": {"type": "string"},
        "entreprise": {"type": "string"},
        "lieu": {"type": "string"},
        "type": {"enum": ["stage", "alternance"]},
        "teletravail": {"enum": list(TELETRAVAIL)},
        "description": {"type": "string"},
        "email": {"type": "string"},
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


def _claude(prompt, contenu, schema, delai, web=False):
    consigne = (DOSSIER / prompt).read_text() + "\n\n## Demande\n\n" + json.dumps(contenu, ensure_ascii=False)
    outils = ["--tools", OUTILS_WEB, "--allowedTools", OUTILS_WEB, "--disallowedTools", "WebFetch(domain:localhost)",
              "WebFetch(domain:127.0.0.1)", "--permission-mode", "dontAsk"] if web else ["--tools", ""]
    try:
        with tempfile.TemporaryDirectory(prefix="wt-bot-") as vide:
            r = subprocess.run(
                [*shlex.split(CLAUDE_CMD), "-p", "--model", "sonnet", "--output-format", "json",
                 "--json-schema", schema, *outils, "--no-session-persistence",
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


def _action(a, ids, active, champs, autorises, liens=frozenset(), dits=""):
    if not isinstance(a, dict) or a.get("type") not in TYPES:
        return None
    t = a["type"]
    if t == "ajouter_offre":
        spontanee = a.get("spontanee") is True
        url = _texte(a.get("url"), 2000, True) if a.get("url") else ""
        entreprise = _texte(a.get("entreprise"), 200, True) if a.get("entreprise") else ""
        if url is None or entreprise is None or (url and url not in liens) or (entreprise and entreprise.lower() not in dits) or not (url or spontanee and entreprise):
            return None
        return {"type": t, "spontanee": spontanee, "url": url, "entreprise": entreprise}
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
    liens, dits = set(), []
    for m in historique:
        if isinstance(m, dict) and m.get("role") == "utilisateur":
            dits.append(str(m.get("texte") or "").lower())
            for u in RE_LIEN.findall(str(m.get("texte") or "")):
                liens.add(u)
                while u[-1] in ".,;:!?)]}":
                    u = u[:-1]
                    liens.add(u)
    actions, recherche = [], False
    for a in liste:
        x = _action(a, ids, active, champs, autorises, liens, "\n".join(dits))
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


def hote_sur(url, schemas=("https",)):
    p = urllib.parse.urlsplit(url)
    h = (p.hostname or "").lower()
    return p.scheme in schemas and "." in h and not re.fullmatch(r"[\d.]+|.*\.(local|localhost|internal|lan|home|arpa)", h)


def job_board(url):
    h = (urllib.parse.urlsplit(url).hostname or "").lower()
    return any(h == d or h.endswith("." + d) for d in JOB_BOARDS)


def valider_offre(brut, demande, recherche):
    if not isinstance(brut, dict):
        return {"raison": "Je n'ai pas réussi à lire la page, réessaie dans un moment."}
    if brut.get("trouvee") is not True:
        return {"raison": _texte(brut.get("raison"), 300) or "Je n'ai pas trouvé ce qu'il faut pour postuler."}
    spontanee = demande["spontanee"]
    url = demande["url"] if demande["url"] and not spontanee else _texte(brut.get("url"), 2000, True) or demande["url"]
    entreprise = _texte(brut.get("entreprise"), 200, True) or demande["entreprise"]
    type_ = brut.get("type") if brut.get("type") in ("stage", "alternance") else ("alternance" if (recherche or {}).get("type") == "alternance" else "stage")
    if spontanee:
        domaine = next((d.strip() for d in re.split(r"[,;\n]", str((recherche or {}).get("domaine") or "")) if d.strip()), "")
        titre = f"{type_.capitalize()} {domaine}".strip()[:300]
    else:
        titre = _texte(brut.get("titre"), 300, True)
    if not url or not entreprise or not titre or not (hote_sur(url) and not job_board(url) if spontanee else hote_sur(url, ("http", "https"))):
        return {"raison": "Il me manque le titre, l'entreprise ou un lien valide pour l'ajouter."}
    email = _texte(brut.get("email"), 254, True) or ""
    if not RE_EMAIL.match(email):
        email = ""
    if spontanee and email:
        h = (urllib.parse.urlsplit(url).hostname or "").lower().removeprefix("www.")
        d = email.rpartition("@")[2].lower()
        if not (d == h or d.endswith("." + h) or h.endswith("." + d)):
            email = ""
    return {
        "url": url, "titre": titre, "entreprise": entreprise, "lieu": _texte(brut.get("lieu"), 200, True) or "", "type": type_,
        "teletravail": brut.get("teletravail") if brut.get("teletravail") in TELETRAVAIL else "",
        "description": _texte(brut.get("description"), 5000) or "", "email": email, "source": "Discord", "spontanee": spontanee,
    }


def lire_offre(demande, recherche):
    if demande["url"] and not hote_sur(demande["url"], ("http", "https")):
        return {"raison": "Ce lien ne mène pas à un site public."}
    try:
        contenu = {**{k: demande[k] for k in ("spontanee", "url", "entreprise")},
                   "recherche": {k: (recherche or {}).get(k, "") for k in ("domaine", "type", "lieux")}}
        return valider_offre(_claude("bot-offre.md", contenu, SCHEMA_OFFRE, DELAI_LIRE, web=True), demande, recherche)
    except Exception as e:
        print(f"cerveau : lire_offre en échec ({type(e).__name__})", file=sys.stderr)
        return valider_offre(None, demande, recherche)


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
    hist2 = [{"role": "utilisateur", "texte": "postule à <https://jobs.exemple.fr/o/42>, et chez Acme ou [ici](https://w.exemple.fr/a_(b))"}]
    ajout = valider_reponse({"reponse": "x", "actions": [
        {"type": "ajouter_offre", "url": "https://jobs.exemple.fr/o/42", "spontanee": False},
        {"type": "ajouter_offre", "url": "https://pirate.exemple/o/1"},
        {"type": "ajouter_offre", "entreprise": "Acme", "spontanee": True},
        {"type": "ajouter_offre", "entreprise": "Acme"},
        {"type": "ajouter_offre", "spontanee": True},
        {"type": "ajouter_offre", "entreprise": "Pirate SA", "spontanee": True},
        {"type": "ajouter_offre", "url": "https://w.exemple.fr/a_(b)"},
    ]}, ctx, hist2)["actions"]
    assert ajout == [
        {"type": "ajouter_offre", "spontanee": False, "url": "https://jobs.exemple.fr/o/42", "entreprise": ""},
        {"type": "ajouter_offre", "spontanee": True, "url": "", "entreprise": "Acme"},
        {"type": "ajouter_offre", "spontanee": False, "url": "https://w.exemple.fr/a_(b)", "entreprise": ""},
    ]
    rech = {"domaine": "Réseaux, Cyber", "type": "les_deux"}
    lu = {"trouvee": True, "raison": "", "url": "https://autre.exemple/x", "titre": "Stage réseau", "entreprise": "Acme", "lieu": "Lyon",
          "type": "stage", "teletravail": "bof", "description": "d", "email": "rh@acme.fr"}
    o = valider_offre(lu, ajout[0], rech)
    assert o["url"] == "https://jobs.exemple.fr/o/42" and o["teletravail"] == "" and o["email"] == "rh@acme.fr" and not o["spontanee"]
    o = valider_offre({**lu, "url": "https://www.acme.fr", "titre": ""}, ajout[1], rech)
    assert o["titre"] == "Stage Réseaux" and o["url"] == "https://www.acme.fr" and o["email"] == "rh@acme.fr" and o["spontanee"]
    assert valider_offre({**lu, "url": "https://www.acme.fr", "email": "rh@ailleurs.fr"}, ajout[1], rech)["email"] == ""
    assert "raison" in valider_offre({**lu, "url": "http://127.0.0.1/x"}, ajout[1], rech)
    assert "raison" in valider_offre({**lu, "url": "https://fr.indeed.com/acme"}, ajout[1], rech)
    assert "raison" in lire_offre({**ajout[0], "url": "http://192.168.1.2/o"}, rech)
    assert "raison" in valider_offre({**lu, "trouvee": False, "raison": "Offre pourvue"}, ajout[0], rech)
    assert "raison" in valider_offre(None, ajout[0], rech)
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
