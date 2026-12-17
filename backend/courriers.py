import logging
import re

from fastapi import APIRouter, HTTPException

import stockage
import taches
from commun import maintenant, sans_accents, sans_coordonnees, trouver, trouver_offre
from controles import reperes_restants
from modeles import MailResultat, MessageEntree, MessageResultat

journal = logging.getLogger(__name__)

router = APIRouter()

OBJET_MAX = 200
CORPS_MAX = 5000
CHAMPS_OFFRE = ("titre", "entreprise", "lieu", "type", "spontanee", "description")


GENRE = re.compile(r"(?:\s*[-–—|:,]\s*|\s+)?[(\[]?\s*\b[hf]\s*/\s*[hf](?:\s*/\s*x)?(?![\w/])\s*[)\]]?", re.I)
PREFIXE_TYPE = re.compile(r"^\s*(?:stage|alternance)\s*[-–—:|]\s*", re.I)
MOT_TYPE = re.compile(r"^(?:STAGE|ALTERNANCE)\b")
BORDS = re.compile(r"^[\s\-–—:|,]+|[\s\-–—:|,]+$")


def titre_propre(titre: str) -> str:
    propre = re.sub(r"\s+", " ", titre).strip()
    propre = PREFIXE_TYPE.sub("", GENRE.sub(" ", propre))
    propre = MOT_TYPE.sub(lambda m: m.group(0).capitalize(), propre)
    propre = BORDS.sub("", re.sub(r"\s{2,}", " ", propre))
    return propre or titre


def remplir(modele: str, offre: dict, nom: str) -> str:
    alternance = offre["type"] == "alternance"
    valeurs = {
        "poste": titre_propre(offre["titre"]), "entreprise": offre["entreprise"], "nom": nom,
        "Type": "Alternance" if alternance else "Stage", "de_type": "d'alternance" if alternance else "de stage",
    }
    modele = modele or ""
    if re.match(r"stag(?:e|iaire)\b" if not alternance else r"alternan(?:ce|te?)\b", sans_accents(valeurs["poste"]), re.I):
        modele = re.sub(r"\{Type\}\s*[–—-]?\s*(?=\{poste\})", "", modele)
    return re.sub(r"\{(\w+)\}", lambda m: valeurs.get(m.group(1), m.group(0)), modele).strip()


def vue_offre_courte(offre: dict, *champs: str) -> dict:
    return {c: offre.get(c, "") for c in champs}


def contexte_mail(tache: dict) -> dict:
    offre = trouver_offre(tache["cible"])
    lettre = stockage.lire("lettres.json").get(tache["cible"], {})
    if not lettre.get("lettre", "").strip():
        raise HTTPException(status_code=400, detail="Aucune lettre pour cette offre")
    parametres = stockage.lire("parametres.json")
    infos = parametres.get("infos_candidat", {})
    nom = stockage.lire("profil.json")["nom"]
    return {
        "offre": vue_offre_courte(offre, *CHAMPS_OFFRE, "notes"),
        "nom": nom,
        "lettre": lettre["lettre"],
        "competences": infos.get("competences", ""),
        "projets": infos.get("projets", ""),
        "modele_objet": remplir(parametres["mail_objet"], offre, nom),
        "modele_corps": remplir(parametres["mail_corps"], offre, nom),
    }


def appliquer_mail(tache: dict, resultat: MailResultat) -> dict:
    if reperes_restants(resultat.objet, "bloquant", "mail") or reperes_restants(resultat.corps, "bloquant", "mail"):
        raise HTTPException(status_code=422, detail="Le mail contient un repère non rempli")
    if len(resultat.objet) > OBJET_MAX or len(resultat.corps) > CORPS_MAX:
        raise HTTPException(status_code=422, detail="Le mail est trop long")
    mail = {"objet": resultat.objet, "corps": resultat.corps, "le": maintenant()}

    def action(lettres):
        lettre = lettres.get(tache["cible"])
        if lettre is None or lettre.get("statut") != "prete":
            raise HTTPException(status_code=409, detail="La lettre a changé : relance le mail.")
        lettre["mail"] = mail

    stockage.modifier("lettres.json", action)
    return {"objet": resultat.objet}


def demander_mail_automatique(identifiant: str) -> None:
    try:
        if not stockage.lire("parametres.json")["mail_claude"]:
            return
        if stockage.lire("lettres.json").get(identifiant, {}).get("statut") != "prete":
            return
        candidature = stockage.lire("candidatures.json").get(identifiant, {})
        if candidature.get("brouillon") or candidature.get("envois"):
            return
        taches.demander("mail", identifiant)
    except HTTPException:
        return
    except Exception:
        journal.warning("Demande automatique du mail impossible", exc_info=True)


@router.post("/api/offres/{identifiant}/mail", status_code=202)
def demander_mail(identifiant: str):
    trouver_offre(identifiant)
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    if lettre.get("statut") in ("demandee", "en_cours") or not lettre.get("lettre", "").strip():
        raise HTTPException(status_code=400, detail="Aucune lettre pour cette offre")
    return taches.demander("mail", identifiant)


def contexte_message(tache: dict) -> dict:
    contact = trouver(stockage.lire("contacts.json"), tache["cible"], "Contact introuvable")
    offre_id = tache["params"].get("offre_id", "")
    offre = vue_offre_courte(trouver_offre(offre_id), *CHAMPS_OFFRE) if offre_id else None
    recherche = stockage.lire("recherche.json")
    infos = stockage.lire("parametres.json").get("infos_candidat", {})
    profil = stockage.lire("profil.json")
    return {
        "contact": vue_offre_courte(contact, "nom", "entreprise", "poste", "notes"),
        "but": tache["params"]["but"],
        "offre": offre,
        "nom": profil["nom"],
        "cv": sans_coordonnees(profil["cv_modele"]),
        "recherche": vue_offre_courte(recherche, "domaine", "type", "lieux"),
        "disponibilite": infos.get("disponibilite", ""),
        "duree": infos.get("duree", ""),
    }


def appliquer_message(tache: dict, resultat: MessageResultat) -> dict:
    message = {
        "objet": resultat.objet, "texte": resultat.texte, "but": tache["params"]["but"],
        "offre_id": tache["params"].get("offre_id", ""), "le": maintenant(),
    }

    def action(contacts):
        contact = next((c for c in contacts if c["id"] == tache["cible"]), None)
        if contact is None:
            return False
        contact["message"] = message
        return True

    return {"enregistre": stockage.modifier("contacts.json", action)}


@router.post("/api/contacts/{identifiant}/message", status_code=202)
def demander_message(identifiant: str, entree: MessageEntree):
    trouver(stockage.lire("contacts.json"), identifiant, "Contact introuvable")
    if entree.offre_id:
        trouver_offre(entree.offre_id)
    elif entree.but == "recommandation":
        raise HTTPException(status_code=400, detail="Choisis l'offre concernée")
    return taches.demander("message", identifiant, {"but": entree.but, "offre_id": entree.offre_id})


taches.declarer("mail", contexte_mail, MailResultat, appliquer_mail)
taches.declarer("message", contexte_message, MessageResultat, appliquer_message)
