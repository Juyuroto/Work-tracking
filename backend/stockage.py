import json
import os
import tempfile
import threading
from typing import Any, Callable

from fastapi import HTTPException

VERROU = threading.Lock()

DEFAUTS = {
    "offres.json": list,
    "contacts.json": list,
    "profil.json": lambda: {
        "nom": "",
        "lettre_modele": "",
        "cv_modele": "",
        "cv_nom": "",
        "cv_le": None,
        "envois": [],
    },
    "lettres.json": dict,
    "candidatures.json": dict,
    "recherche.json": lambda: {
        "domaine": "",
        "type": "les_deux",
        "lieux": "",
        "mots_cles": "",
        "intervalle_heures": 8,
        "demande_en_attente": False,
        "annulation_demandee": False,
        "derniere_passe": None,
        "passe_prise_le": None,
    },
}


def dossier_donnees() -> str:
    return os.environ.get("DATA_DIR", "/app/data")


def ecrire_json_atomique(data: Any, chemin_fichier: str) -> None:
    dossier = os.path.dirname(chemin_fichier) or "."
    os.makedirs(dossier, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=dossier, delete=False, suffix=".tmp") as f:
        try:
            json.dump(data, f, indent=2, ensure_ascii=False)
        except BaseException:
            os.remove(f.name)
            raise
    os.replace(f.name, chemin_fichier)


def illisible(nom: str) -> HTTPException:
    return HTTPException(status_code=500, detail=f"Fichier de données illisible : {nom}")


def lire(nom: str) -> Any:
    defaut = DEFAUTS[nom]()
    try:
        with open(os.path.join(dossier_donnees(), nom), encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return defaut
    except (ValueError, OSError):
        raise illisible(nom)
    if not isinstance(data, type(defaut)):
        raise illisible(nom)
    if isinstance(defaut, dict):
        return {**defaut, **data}
    return data


def modifier(nom: str, fonction: Callable[[Any], Any]) -> Any:
    with VERROU:
        data = lire(nom)
        resultat = fonction(data)
        ecrire_json_atomique(data, os.path.join(dossier_donnees(), nom))
        return resultat
