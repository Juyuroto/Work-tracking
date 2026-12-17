import uuid
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter

import stockage
import taches
from commun import maintenant, trouver
from modeles import EvenementModif, EvenementsResultat, normaliser_url

router = APIRouter()

PARIS = ZoneInfo("Europe/Paris")


def aujourdhui() -> date:
    return datetime.now(PARIS).date()


def a_venir(evenement: dict, jour: date) -> bool:
    return date.fromisoformat(evenement.get("fin") or evenement["debut"]) >= jour


def cle(evenement: dict) -> tuple:
    return normaliser_url(evenement["url"]), evenement["debut"]


@router.get("/api/evenements")
def lister_evenements():
    donnees = stockage.lire("evenements.json")
    jour = aujourdhui()
    visibles = [e for e in donnees["evenements"] if not e["masque"] and a_venir(e, jour)]
    return {"le": donnees["le"], "evenements": sorted(visibles, key=lambda e: e["debut"])}


@router.post("/api/evenements/chercher", status_code=202)
def chercher_evenements():
    return taches.demander("evenements")


@router.patch("/api/evenements/{identifiant}")
def modifier_evenement(identifiant: str, entree: EvenementModif):
    def action(donnees):
        evenement = trouver(donnees["evenements"], identifiant, "Événement introuvable")
        evenement["masque"] = entree.masque
        return evenement

    return stockage.modifier("evenements.json", action)


def contexte(tache: dict) -> dict:
    recherche = stockage.lire("recherche.json")
    return {
        "domaine": recherche["domaine"], "type": recherche["type"], "lieux": recherche["lieux"],
        "date": aujourdhui().isoformat(),
    }


def appliquer(tache: dict, resultat: EvenementsResultat) -> dict:
    jour = aujourdhui()
    trouves = [e.model_dump(mode="json") for e in resultat.evenements]
    trouves = [e for e in trouves if a_venir(e, jour)]

    def action(donnees):
        existants = {cle(e): e for e in donnees["evenements"]}
        ajoutes = 0
        for evenement in trouves:
            ancien = existants.get(cle(evenement))
            if ancien:
                ancien.update(evenement)
            else:
                nouveau = {**evenement, "id": uuid.uuid4().hex, "masque": False}
                donnees["evenements"].append(nouveau)
                existants[cle(nouveau)] = nouveau
                ajoutes += 1
        donnees["evenements"][:] = [e for e in donnees["evenements"] if a_venir(e, jour)]
        donnees["le"] = maintenant()
        return ajoutes

    return {"ajoutes": stockage.modifier("evenements.json", action), "trouves": len(trouves)}


taches.declarer("evenements", contexte, EvenementsResultat, appliquer)
