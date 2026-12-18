import json
import os
import tempfile
import threading
from typing import Any, Callable

from fastapi import HTTPException

VERROU = threading.Lock()

MAIL_OBJET = "Candidature – {Type} – {poste}"
MAIL_CORPS = (
    "Bonjour,\n\nJe vous envoie ma candidature pour le poste « {poste} » chez {entreprise}.\n\n"
    "Vous trouverez mon CV et ma lettre de motivation en pièces jointes. "
    "Je suis disponible pour en parler, sur place ou à distance.\n\nCordialement,\n{nom}"
)
MAIL_RELANCE = (
    "Bonjour,\n\nJe reviens vers vous au sujet de ma candidature « {poste} » chez {entreprise}. "
    "Avez-vous pu la regarder ?\n\nElle est toujours d'actualité et je suis disponible pour en parler.\n\n"
    "Cordialement,\n{nom}"
)

INFOS_CANDIDAT = (
    "email", "telephone", "adresse", "code_postal", "ville", "pays", "linkedin", "site", "github", "competences", "projets",
    "disponibilite", "duree", "permis", "mobilite", "pretentions", "autorisation_travail", "autres",
    "civilite", "date_naissance", "nationalite", "preavis", "niveau_etudes", "ecole", "formation", "fin_etudes", "langues",
    "experience", "handicap",
)


def relance_jours_defaut() -> int:
    try:
        return min(60, max(1, int(os.environ.get("RELANCE_JOURS") or 7)))
    except ValueError:
        return 7


def parametres_defaut() -> dict:
    return {
        "sources": [
            {"nom": nom, "url": url, "active": True}
            for nom, url in (
                ("France Travail", "francetravail.fr"),
                ("APEC", "apec.fr"),
                ("Welcome to the Jungle", "welcometothejungle.com"),
                ("HelloWork", "hellowork.com"),
                ("Jobteaser", "jobteaser.com"),
                ("La bonne alternance", "labonnealternance.apprentissage.beta.gouv.fr"),
            )
        ],
        "sources_exclues": ["linkedin.com", "indeed.com", "indeed.fr"],
        "recherche_large": True,
        "relance_jours": relance_jours_defaut(),
        "relances_max": 2,
        "modele_lettres": "sonnet",
        "boite_active": True,
        "boite_intervalle_min": 10,
        "mail_objet": MAIL_OBJET,
        "mail_corps": MAIL_CORPS,
        "mail_relance": MAIL_RELANCE,
        "sites_carrieres": [],
        "note_auto": True,
        "verification_auto": True,
        "mail_claude": True,
        "objectif_semaine": 5,
        "debut_vise": "",
        "infos_candidat": {
            **{c: "" for c in INFOS_CANDIDAT},
            "pays": "France",
        },
    }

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
    "formulaires.json": dict,
    "taches.json": list,
    "controles.json": dict,
    "entreprises.json": list,
    "evenements.json": lambda: {"le": None, "evenements": []},
    "comptes.json": dict,
    "parametres.json": parametres_defaut,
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


def offre_defaut() -> dict:
    return {
        "spontanee": False,
        "autres_liens": [],
        "note": None,
        "note_pourquoi": "",
        "note_points_forts": [],
        "note_blocages": [],
        "note_le": None,
        "expiree": False,
        "expiree_raison": "",
        "verifiee_le": None,
    }


def vue_offre(offre: dict) -> dict:
    return {**offre_defaut(), **offre}


def vue_contact(contact: dict) -> dict:
    return {"relance_le": None, "dernier_echange_le": None, "message": None, **contact}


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
    if os.path.basename(chemin_fichier) == "comptes.json":
        os.chmod(f.name, 0o600)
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
