from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from pydantic import ValidationError

import stockage
import taches
from commun import ajouter_lien, lire_date, maintenant, nouvelle_offre, trouver_doublon, url_connue
from modeles import AnnonceResultat, DepuisLienEntree, NoteResultat, OffreManuelle, VerificationResultat, hote_public

router = APIRouter()

STATUTS_ACTIFS = ("nouvelle", "enregistree")
NOTES_PAR_LOT = 15
VERIFICATIONS_PAR_LOT = 10
DELAI_VERIFICATION = timedelta(days=3)
DELAI_LOT = timedelta(hours=1)
SOURCE_LIEN = "Ajout par lien"
MESSAGE_INEXPLOITABLE = "Page lue, mais ce n'est pas une offre exploitable : ajoute-la à la main."


def a_traiter(offre: dict) -> bool:
    return offre["statut"] in STATUTS_ACTIFS and not offre.get("spontanee")


def a_noter() -> list:
    offres = [o for o in stockage.lire("offres.json") if a_traiter(o) and not o.get("note_le")]
    return sorted(offres, key=lambda o: o["trouvee_le"], reverse=True)


def a_verifier() -> list:
    limite = datetime.now(timezone.utc) - DELAI_VERIFICATION
    offres = [
        o for o in stockage.lire("offres.json")
        if a_traiter(o) and hote_public(o["url"])
        and (lire_date(o["trouvee_le"]) or datetime.now(timezone.utc)) < limite
        and (lire_date(o.get("verifiee_le")) or datetime.min.replace(tzinfo=timezone.utc)) < limite
    ]
    return sorted(offres, key=lambda o: (o.get("verifiee_le") or "", o["trouvee_le"]))


def demander_notes(force: bool = False) -> None:
    ids = [o["id"] for o in a_noter()[:NOTES_PAR_LOT]]
    if not ids or (not force and (not stockage.lire("parametres.json").get("note_auto") or taches.echec_recent("note"))):
        return
    if not force and not stockage.lire("profil.json")["cv_modele"].strip():
        return
    try:
        taches.demander("note", "", {"offre_ids": ids})
    except HTTPException as e:
        if e.status_code != 409:
            raise


def demander_verifications() -> None:
    if not stockage.lire("parametres.json").get("verification_auto") or taches.echec_recent("verification"):
        return
    derniere = taches.derniere("verification")
    lancee = lire_date(derniere["demandee_le"]) if derniere else None
    if lancee and datetime.now(timezone.utc) - lancee < DELAI_LOT:
        return
    ids = [o["id"] for o in a_verifier()[:VERIFICATIONS_PAR_LOT]]
    if not ids:
        return
    try:
        taches.demander("verification", "", {"offre_ids": ids})
    except HTTPException as e:
        if e.status_code != 409:
            raise


taches.automatiques.extend([demander_notes, demander_verifications])


def offres_demandees(tache: dict) -> list:
    demandees = set(tache["params"].get("offre_ids", []))
    return [o for o in stockage.lire("offres.json") if o["id"] in demandees]


def contexte_note(tache: dict) -> dict:
    profil = stockage.lire("profil.json")
    if not profil["cv_modele"].strip():
        raise HTTPException(status_code=400, detail="Ajoute le texte de ton CV pour que Claude puisse noter les offres")
    offres = offres_demandees(tache)
    if not offres:
        raise HTTPException(status_code=409, detail="Ces offres n'existent plus")
    infos = stockage.lire("parametres.json")["infos_candidat"]
    recherche = stockage.lire("recherche.json")
    return {
        "cv": profil["cv_modele"],
        "competences": infos.get("competences", ""),
        "projets": infos.get("projets", ""),
        "recherche": {c: recherche[c] for c in ("domaine", "type", "lieux", "mots_cles")},
        "infos": {c: infos.get(c, "") for c in ("disponibilite", "duree", "mobilite", "niveau_etudes", "formation", "fin_etudes")},
        "offres": [
            {**{c: o.get(c, "") for c in ("id", "titre", "entreprise", "lieu", "type", "teletravail")}, "description": o.get("description", "")[:3000]}
            for o in offres
        ],
    }


def appliquer_note(tache: dict, resultat: NoteResultat) -> dict:
    demandees = set(tache["params"].get("offre_ids", []))
    notes = {n.offre_id: n for n in reversed(resultat.notes) if n.offre_id in demandees}

    def action(offres):
        instant = maintenant()
        for offre in offres:
            if offre["id"] not in demandees:
                continue
            offre["note_le"] = instant
            note = notes.get(offre["id"])
            if note:
                offre.update(note=note.note, note_pourquoi=note.pourquoi, note_points_forts=note.points_forts, note_blocages=note.blocages)

    stockage.modifier("offres.json", action)
    return {"notees": len(notes)}


def contexte_verification(tache: dict) -> dict:
    offres = [o for o in offres_demandees(tache) if hote_public(o["url"])]
    if not offres:
        raise HTTPException(status_code=409, detail="Ces offres n'existent plus")
    return {"offres": [{c: o[c] for c in ("id", "titre", "entreprise", "url")} for o in offres]}


def appliquer_verification(tache: dict, resultat: VerificationResultat) -> dict:
    demandees = set(tache["params"].get("offre_ids", []))
    etats = {v.offre_id: v for v in reversed(resultat.offres) if v.offre_id in demandees}

    def action(offres):
        instant = maintenant()
        for offre in offres:
            if offre["id"] not in demandees:
                continue
            offre["verifiee_le"] = instant
            verif = etats.get(offre["id"])
            if verif and verif.etat == "expiree":
                offre.update(expiree=True, expiree_raison=verif.raison)
            elif verif and verif.etat == "ouverte":
                offre.update(expiree=False, expiree_raison="")

    stockage.modifier("offres.json", action)
    return {"verifiees": len(etats)}


def contexte_annonce(tache: dict) -> dict:
    return {"url": tache["cible"]}


def appliquer_annonce(tache: dict, resultat: AnnonceResultat) -> dict:
    if not resultat.trouvee:
        raise HTTPException(status_code=422, detail=resultat.raison or MESSAGE_INEXPLOITABLE)
    if not resultat.titre or not resultat.entreprise or not resultat.type:
        raise HTTPException(status_code=422, detail=MESSAGE_INEXPLOITABLE)
    url = tache["cible"]
    try:
        entree = OffreManuelle.model_validate({
            "url": url, "titre": resultat.titre, "entreprise": resultat.entreprise, "lieu": resultat.lieu, "type": resultat.type,
            "teletravail": resultat.teletravail, "description": resultat.description, "source": SOURCE_LIEN,
            "publiee_le": resultat.publiee_le, "email": resultat.email, "statut": "enregistree",
        })
    except ValidationError:
        raise HTTPException(status_code=422, detail=MESSAGE_INEXPLOITABLE)

    def action(offres):
        if url_connue(offres, url):
            raise HTTPException(status_code=409, detail="Cette offre existe déjà")
        doublon = trouver_doublon(offres, entree.model_dump())
        if doublon is not None:
            ajouter_lien(doublon, url, SOURCE_LIEN)
            return {"offre_id": doublon["id"]}
        offre = nouvelle_offre(entree, "enregistree")
        offres.append(offre)
        return {"offre_id": offre["id"]}

    return stockage.modifier("offres.json", action)


taches.declarer("note", contexte_note, NoteResultat, appliquer_note)
taches.declarer("verification", contexte_verification, VerificationResultat, appliquer_verification)
taches.declarer("annonce", contexte_annonce, AnnonceResultat, appliquer_annonce)


@router.post("/api/offres/depuis-lien", status_code=202)
def ajouter_depuis_lien(entree: DepuisLienEntree):
    url = entree.url
    if url_connue(stockage.lire("offres.json"), url):
        raise HTTPException(status_code=409, detail="Une offre avec cette URL existe déjà")
    return taches.demander("annonce", url)


@router.post("/api/offres/noter", status_code=202)
def renoter():
    def action(offres):
        concernees = [o for o in offres if a_traiter(o)]
        for offre in concernees:
            offre["note_le"] = None
        return len(concernees)

    nombre = stockage.modifier("offres.json", action)
    demander_notes(force=True)
    return {"a_noter": nombre}
