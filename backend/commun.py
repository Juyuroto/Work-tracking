import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

import stockage

DERNIER_APPEL = {"veille": None, "lettre": None, "formulaire": None, "taches": None}


def maintenant() -> str:
    return datetime.now(timezone.utc).isoformat()


def lire_date(valeur) -> Optional[datetime]:
    try:
        date = datetime.fromisoformat(valeur)
    except (TypeError, ValueError):
        return None
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)


def signaler(agent: str):
    DERNIER_APPEL[agent] = maintenant()


def trouver(liste: list, identifiant: str, message: str) -> dict:
    for element in liste:
        if element["id"] == identifiant:
            return element
    raise HTTPException(status_code=404, detail=message)


def trouver_offre(identifiant: str) -> dict:
    return stockage.vue_offre(trouver(stockage.lire("offres.json"), identifiant, "Offre introuvable"))


def nouvelle_offre(entree, statut: str, **champs) -> dict:
    offre = {**stockage.offre_defaut(), **entree.model_dump(mode="json", exclude={"statut"})}
    offre.update(id=uuid.uuid4().hex, trouvee_le=maintenant(), statut=statut, notes="", **champs)
    return offre


def candidature_vide() -> dict:
    return {"brouillon": None, "envois": [], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": []}


def lire_candidature(donnees: dict, identifiant: str) -> dict:
    return {**candidature_vide(), **donnees.get(identifiant, {})}


def entree_modifiable(donnees: dict, identifiant: str) -> dict:
    entree = donnees.setdefault(identifiant, {})
    for cle, defaut in candidature_vide().items():
        entree.setdefault(cle, defaut)
    return entree


def ajouter_evenement(entree: dict, type_: str, texte: str, le: Optional[str] = None) -> None:
    entree["evenements"].append({"le": le or maintenant(), "type": type_, "texte": texte})
