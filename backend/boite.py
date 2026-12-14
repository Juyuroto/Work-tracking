import asyncio
import email
import imaplib
import logging
import os
import re
import ssl
from datetime import datetime, timedelta, timezone
from email import policy
from email.utils import parseaddr

import stockage

journal = logging.getLogger("boite")

ETAT = {"derniere_verif": None, "erreur": ""}
MOIS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
EMAIL = re.compile(r"^[^@\s\"\\]+@[^@\s\"\\]+\.[^@\s\"\\]+$")
IDENTIFIANT = re.compile(r"<[^<>\s]+>")
CITATION = re.compile(r"^(Le|On)\s.{0,300}?(a écrit|wrote)\s*:", re.MULTILINE | re.DOTALL)
AUTOMATIQUE = re.compile(
    r"réponse automatique|absence|absent|out of office|automatic reply|auto-?reply|accusé de réception|acknowledg|vacation",
    re.IGNORECASE,
)


def maintenant() -> datetime:
    return datetime.now(timezone.utc)


def lire_date(valeur) -> datetime | None:
    try:
        date = datetime.fromisoformat(valeur)
    except (TypeError, ValueError):
        return None
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)


def configuration() -> dict | None:
    hote = os.environ.get("IMAP_HOST", "")
    if not hote and os.environ.get("SMTP_HOST") == "smtp.gmail.com":
        hote = "imap.gmail.com"
    utilisateur = os.environ.get("SMTP_USER", "")
    mot_de_passe = os.environ.get("SMTP_PASSWORD", "")
    if not (hote and utilisateur and mot_de_passe):
        return None
    try:
        port = int(os.environ.get("IMAP_PORT") or 993)
    except ValueError:
        port = 993
    return {"hote": hote, "port": port, "utilisateur": utilisateur, "mot_de_passe": mot_de_passe}


def parametres() -> dict:
    return stockage.lire("parametres.json")


def intervalle() -> int:
    return parametres()["boite_intervalle_min"] * 60


def jours_relance() -> int:
    return parametres()["relance_jours"]


def relances_max() -> int:
    return parametres()["relances_max"]


def active() -> bool:
    return parametres()["boite_active"] and configuration() is not None


def migrer_anciens_envois() -> None:
    lettres = stockage.lire("lettres.json")
    donnees = stockage.lire("candidatures.json")
    anciens = [i for i, l in lettres.items() if l.get("envoyee_le") and not donnees.get(i, {}).get("envois")]
    if not anciens:
        return

    def action(candidatures):
        for identifiant in anciens:
            lettre = lettres[identifiant]
            entree = candidatures.setdefault(identifiant, {})
            if entree.get("envois"):
                continue
            le = lettre["envoyee_le"]
            entree.setdefault("brouillon", None)
            entree.setdefault("reponses", [])
            entree.setdefault("evenements", [])
            entree["envois"] = [{"le": le, "a": lettre.get("envoyee_a") or "", "objet": "", "corps": "", "cv": "", "relance": False, "message_id": ""}]
            entree["evenements"].append({"le": le, "type": "envoi", "texte": f"À {lettre.get('envoyee_a') or ''}"})
            date = lire_date(le)
            entree["relance_le"] = (date + timedelta(days=jours_relance())).isoformat() if date else None

    stockage.modifier("candidatures.json", action)


def etat() -> dict:
    return {"active": active(), **ETAT}


def extrait_sans_citation(texte: str) -> str:
    coupure = CITATION.search(texte)
    if coupure:
        texte = texte[: coupure.start()]
    lignes = [l for l in texte.splitlines() if not l.lstrip().startswith(">")]
    return re.sub(r"\s+", " ", " ".join(lignes)).strip()[:500]


def est_automatique(message, objet: str) -> bool:
    auto = message.get("Auto-Submitted")
    if auto is not None and str(auto).strip().lower() != "no":
        return True
    return bool(AUTOMATIQUE.search(objet))


def date_reception(message) -> datetime:
    try:
        date = message["Date"].datetime
        return date if date.tzinfo else date.replace(tzinfo=timezone.utc)
    except Exception:
        return maintenant()


def choisir_offre(message, par_message_id: dict, par_adresse: dict, recu: datetime) -> str | None:
    references = f"{message.get('In-Reply-To', '')} {message.get('References', '')}"
    for jeton in IDENTIFIANT.findall(references):
        if jeton in par_message_id:
            return par_message_id[jeton]
    adresse = parseaddr(str(message.get("From", "")))[1].lower()
    candidats = [(le, offre_id) for le, offre_id in par_adresse.get(adresse, []) if le <= recu]
    return max(candidats)[1] if candidats else None


def convertir(brut: bytes, par_message_id: dict, par_adresse: dict):
    message = email.message_from_bytes(brut, policy=policy.default)
    recu = date_reception(message)
    offre_id = choisir_offre(message, par_message_id, par_adresse, recu)
    identifiant = str(message.get("Message-ID", "")).strip()
    if offre_id is None or not identifiant:
        return None
    nom, adresse = parseaddr(str(message.get("From", "")))
    objet = re.sub(r"\s+", " ", str(message.get("Subject", ""))).strip()[:300]
    corps = message.get_body(preferencelist=("plain",))
    try:
        texte = corps.get_content() if corps is not None else ""
    except Exception:
        texte = ""
    reponse = {
        "le": recu.astimezone(timezone.utc).isoformat(),
        "de": (f"{nom} <{adresse}>" if nom else adresse)[:320],
        "objet": objet,
        "extrait": extrait_sans_citation(texte),
        "automatique": est_automatique(message, objet),
        "vue": False,
        "message_id": identifiant,
    }
    return offre_id, reponse


def recherches(depuis: str, par_message_id: dict, par_adresse: dict) -> list[tuple]:
    criteres = []
    for identifiant in par_message_id:
        if identifiant.isascii() and '"' not in identifiant and "\\" not in identifiant:
            criteres.append(("SINCE", depuis, "HEADER", "In-Reply-To", f'"{identifiant}"'))
            criteres.append(("SINCE", depuis, "HEADER", "References", f'"{identifiant}"'))
    for adresse in par_adresse:
        if adresse.isascii() and EMAIL.match(adresse):
            criteres.append(("SINCE", depuis, "FROM", f'"{adresse}"'))
    return criteres


def lire_boite(config: dict, envois: list[tuple[str, dict]]) -> list[tuple[str, dict]]:
    par_message_id = {e["message_id"]: i for i, e in envois if e.get("message_id")}
    par_adresse: dict = {}
    for i, e in envois:
        le = lire_date(e.get("le"))
        if le and e.get("a"):
            par_adresse.setdefault(e["a"].lower(), []).append((le, i))
    plus_ancien = min(lire_date(e.get("le")) or maintenant() for _, e in envois) - timedelta(days=1)
    depuis = f"{plus_ancien.day:02d}-{MOIS[plus_ancien.month - 1]}-{plus_ancien.year}"
    imap = imaplib.IMAP4_SSL(config["hote"], config["port"], ssl_context=ssl.create_default_context(), timeout=30)
    trouvees = []
    try:
        imap.login(config["utilisateur"], config["mot_de_passe"])
        imap.select("INBOX", readonly=True)
        numeros: set = set()
        for critere in recherches(depuis, par_message_id, par_adresse):
            _, data = imap.search(None, *critere)
            numeros.update(data[0].split() if data and data[0] else [])
        for numero in sorted(numeros, key=int):
            _, data = imap.fetch(numero, "(BODY.PEEK[])")
            brut = next((p[1] for p in data if isinstance(p, tuple)), None)
            if not brut:
                continue
            try:
                trouvee = convertir(brut, par_message_id, par_adresse)
            except Exception:
                continue
            if trouvee:
                trouvees.append(trouvee)
    finally:
        try:
            imap.logout()
        except Exception:
            pass
    return trouvees


def enregistrer(trouvees: list[tuple[str, dict]]) -> list[str]:
    humaines: list[str] = []

    def action(donnees):
        for offre_id, reponse in trouvees:
            entree = donnees.get(offre_id)
            if entree is None or any(r.get("message_id") == reponse["message_id"] for r in entree.get("reponses", [])):
                continue
            entree.setdefault("reponses", []).append(reponse)
            if not reponse["automatique"]:
                entree.setdefault("evenements", []).append(
                    {"le": reponse["le"], "type": "reponse", "texte": reponse["objet"] or reponse["de"]}
                )
                entree["relance_le"] = None
                humaines.append(offre_id)

    stockage.modifier("candidatures.json", action)
    if humaines:

        def passer(offres):
            for offre in offres:
                if offre["id"] in humaines and offre["statut"] == "postulee":
                    offre["statut"] = "reponse"

        stockage.modifier("offres.json", passer)
    return humaines


def verifier() -> None:
    try:
        migrer_anciens_envois()
        config = configuration() if parametres()["boite_active"] else None
        envois = [
            (offre_id, e)
            for offre_id, c in stockage.lire("candidatures.json").items()
            for e in c.get("envois", [])
        ]
        if config is None or not envois:
            return
        enregistrer(lire_boite(config, envois))
        ETAT.update(derniere_verif=maintenant().isoformat(), erreur="")
    except Exception as e:
        journal.warning("Lecture de la boîte impossible : %s", type(e).__name__)
        ETAT["erreur"] = f"Lecture de la boîte impossible ({type(e).__name__})"


async def boucle() -> None:
    while True:
        await asyncio.to_thread(verifier)
        try:
            pause = await asyncio.to_thread(intervalle)
        except Exception:
            pause = 600
        await asyncio.sleep(pause)
