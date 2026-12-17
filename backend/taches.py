import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional

from fastapi import APIRouter, HTTPException
from pydantic import ValidationError

import stockage
from commun import lire_date, maintenant, signaler
from modeles import AgentTacheEntree

journal = logging.getLogger(__name__)

router = APIRouter()

ACTIVES = ("demandee", "en_cours")
DELAI_INTERROMPUE = timedelta(minutes=15)
FINIES_MAX = 200
LONGUES = ("note", "verification", "entreprises", "evenements", "entretien")
MODELES_IA = {"verification": "haiku", "annonce": "haiku", "note": "sonnet"}

types: dict = {}
automatiques: list[Callable[[], None]] = []


def declarer(type_: str, contexte: Callable[[dict], dict], modele, appliquer: Callable, modele_ia: Optional[str] = None) -> None:
    types[type_] = {"contexte": contexte, "modele": modele, "appliquer": appliquer, "modele_ia": modele_ia}


def vue_tache(tache: dict) -> dict:
    return {c: v for c, v in tache.items() if c not in ("jeton", "params")}


def modele_ia_de(type_: str) -> str:
    return types.get(type_, {}).get("modele_ia") or MODELES_IA.get(type_) or stockage.lire("parametres.json")["modele_lettres"]


def elaguer(taches: list) -> None:
    finies = sorted((t for t in taches if t["statut"] not in ACTIVES), key=lambda t: t["maj_le"])
    for ancienne in finies[: max(0, len(finies) - FINIES_MAX)]:
        taches.remove(ancienne)


def demander(type_: str, cible: str = "", params: Optional[dict] = None) -> dict:
    if type_ not in types:
        raise HTTPException(status_code=500, detail=f"Type de tâche inconnu : {type_}")

    def action(taches):
        for ancienne in [t for t in taches if t["type"] == type_ and t["cible"] == cible]:
            if ancienne["statut"] in ACTIVES:
                raise HTTPException(status_code=409, detail="Claude s'en occupe déjà")
            taches.remove(ancienne)
        instant = maintenant()
        tache = {
            "id": uuid.uuid4().hex, "type": type_, "cible": cible, "statut": "demandee", "erreur": "", "jeton": "",
            "params": params or {}, "resultat": None, "demandee_le": instant, "commencee_le": None, "maj_le": instant,
        }
        taches.append(tache)
        elaguer(taches)
        return vue_tache(tache)

    return stockage.modifier("taches.json", action)


def expirer() -> None:
    limite = datetime.now(timezone.utc) - DELAI_INTERROMPUE

    def interrompue(t):
        return t["statut"] == "en_cours" and (lire_date(t["maj_le"]) or limite) < limite

    if not any(interrompue(t) for t in stockage.lire("taches.json")):
        return

    def action(taches):
        for t in taches:
            if interrompue(t):
                t.update(statut="erreur", erreur="Interrompue : relance-la.", jeton="", maj_le=maintenant())

    stockage.modifier("taches.json", action)


def actives() -> list:
    expirer()
    return [
        {"id": t["id"], "type": t["type"], "cible": t["cible"], "statut": t["statut"],
         "depuis": t["demandee_le"] if t["statut"] == "demandee" else t["commencee_le"] or t["demandee_le"]}
        for t in sorted(stockage.lire("taches.json"), key=lambda t: t["demandee_le"])
        if t["statut"] in ACTIVES
    ]


def derniere(type_: str, cible: str = "") -> Optional[dict]:
    return next((t for t in stockage.lire("taches.json") if t["type"] == type_ and t["cible"] == cible), None)


def echec_recent(type_: str, cible: str = "") -> bool:
    tache = derniere(type_, cible)
    fin = lire_date(tache["maj_le"]) if tache and tache["statut"] == "erreur" else None
    return fin is not None and datetime.now(timezone.utc) - fin < timedelta(hours=1)


def supprimer(offre_id: str) -> None:
    def action(taches):
        taches[:] = [t for t in taches if t["cible"] != offre_id and t["params"].get("offre_id") != offre_id]

    stockage.modifier("taches.json", action)


def terminer(identifiant: str, statut: str, erreur: str = "", resultat: Optional[dict] = None, jeton: Optional[str] = None) -> bool:
    def action(taches):
        tache = next((t for t in taches if t["id"] == identifiant), None)
        if tache is None or tache["statut"] not in ACTIVES or (jeton is not None and tache["jeton"] != jeton):
            return False
        tache.update(statut=statut, erreur=erreur[:1000], resultat=resultat, jeton="", maj_le=maintenant())
        elaguer(taches)
        return True

    return stockage.modifier("taches.json", action)


def reserver(identifiant: str) -> Optional[str]:
    def action(taches):
        tache = next((t for t in taches if t["id"] == identifiant), None)
        if tache is None or tache["statut"] != "demandee":
            return None
        instant = maintenant()
        tache.update(statut="en_cours", jeton=uuid.uuid4().hex, commencee_le=instant, maj_le=instant)
        return tache["jeton"]

    return stockage.modifier("taches.json", action)


def prendre() -> Optional[dict]:
    for tache in sorted((t for t in stockage.lire("taches.json") if t["statut"] == "demandee"), key=lambda t: (t["type"] in LONGUES, t["demandee_le"])):
        declaration = types.get(tache["type"])
        if declaration is None:
            terminer(tache["id"], "erreur", "Type de tâche inconnu")
            continue
        try:
            contexte = declaration["contexte"](tache)
        except HTTPException as e:
            terminer(tache["id"], "erreur", str(e.detail))
            continue
        except Exception:
            journal.exception("Préparation en échec : %s", tache["type"])
            terminer(tache["id"], "erreur", "Préparation impossible")
            continue
        jeton = reserver(tache["id"])
        if jeton:
            return {
                "demandee": True, "id": tache["id"], "jeton": jeton, "type": tache["type"],
                "modele_ia": modele_ia_de(tache["type"]), "contexte": contexte,
            }
    return None


def lancer_automatiques() -> None:
    for fonction in automatiques:
        try:
            fonction()
        except Exception:
            journal.exception("Tâche automatique en échec : %s", fonction.__name__)


@router.get("/api/taches")
def lister_taches(type: str = "", cible: Optional[str] = None):
    expirer()
    taches = [t for t in stockage.lire("taches.json") if (not type or t["type"] == type) and (cible is None or t["cible"] == cible)]
    return [vue_tache(t) for t in sorted(taches, key=lambda t: t["demandee_le"], reverse=True)]


@router.post("/api/taches/{identifiant}/annuler")
def annuler_tache(identifiant: str):
    def action(taches):
        tache = next((t for t in taches if t["id"] == identifiant), None)
        if tache is None:
            raise HTTPException(status_code=404, detail="Tâche introuvable")
        if tache["statut"] not in ACTIVES:
            raise HTTPException(status_code=409, detail="Cette tâche est déjà finie")
        tache.update(statut="erreur", erreur="Annulée depuis l'app", jeton="", maj_le=maintenant())
        elaguer(taches)
        return vue_tache(tache)

    return stockage.modifier("taches.json", action)


@router.post("/api/agent/tache/demande")
def prendre_demande_tache():
    signaler("taches")
    expirer()
    reponse = prendre()
    if reponse is None and not any(t["statut"] == "demandee" for t in stockage.lire("taches.json")):
        lancer_automatiques()
        reponse = prendre()
    return reponse or {"demandee": False}


def tache_active(identifiant: str, jeton: str) -> Optional[dict]:
    tache = next((t for t in stockage.lire("taches.json") if t["id"] == identifiant), None)
    if tache and jeton and tache["statut"] == "en_cours" and secrets.compare_digest(tache["jeton"], jeton):
        return tache
    return None


@router.get("/api/agent/tache/{identifiant}")
def tache_toujours_active(identifiant: str, jeton: str = ""):
    signaler("taches")
    actif = tache_active(identifiant, jeton) is not None
    if actif:
        def battement(taches):
            for t in taches:
                if t["id"] == identifiant and t["statut"] == "en_cours":
                    t["maj_le"] = maintenant()

        stockage.modifier("taches.json", battement)
    return {"active": actif}


@router.put("/api/agent/tache/{identifiant}")
def enregistrer_tache_agent(identifiant: str, entree: AgentTacheEntree):
    tache = tache_active(identifiant, entree.jeton)
    if tache is None:
        raise HTTPException(status_code=409, detail="Demande remplacée ou supprimée")
    if entree.statut == "erreur":
        terminer(identifiant, "erreur", entree.erreur or "Claude n'a pas pu finir", jeton=entree.jeton)
        return {"ok": True}
    declaration = types[tache["type"]]
    try:
        if entree.resultat is None:
            raise ValueError("résultat absent")
        resultat = declaration["modele"].model_validate(entree.resultat)
    except (ValidationError, ValueError):
        terminer(identifiant, "erreur", "Réponse de Claude illisible", jeton=entree.jeton)
        return {"ok": True}
    try:
        applique = declaration["appliquer"](tache, resultat)
    except HTTPException as e:
        terminer(identifiant, "erreur", str(e.detail), jeton=entree.jeton)
        return {"ok": True}
    except Exception:
        journal.exception("Application du résultat en échec : %s", tache["type"])
        terminer(identifiant, "erreur", "Résultat impossible à enregistrer", jeton=entree.jeton)
        return {"ok": True}
    if not terminer(identifiant, "ok", resultat=applique, jeton=entree.jeton):
        raise HTTPException(status_code=409, detail="Demande remplacée ou supprimée")
    return {"ok": True}
