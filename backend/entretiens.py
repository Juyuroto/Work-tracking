import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Response

import documents
import stockage
import taches
from commun import (
    ajouter_evenement,
    entree_modifiable,
    fin_entretien,
    lire_candidature,
    lire_date,
    maintenant,
    sans_coordonnees,
    trouver,
    trouver_offre,
)
from modeles import EntretienEntree, EntretienResultat

router = APIRouter()

TYPES = {"visio": "Visio", "telephone": "Téléphone", "sur_place": "Sur place"}


def trouver_entretien(donnees: dict, offre_id: str, entretien_id: str) -> dict:
    return trouver(lire_candidature(donnees, offre_id)["entretiens"], entretien_id, "Entretien introuvable")


@router.post("/api/offres/{identifiant}/entretiens", status_code=201)
def ajouter_entretien(identifiant: str, entree: EntretienEntree):
    trouver_offre(identifiant)
    entretien = {**entree.model_dump(), "id": uuid.uuid4().hex, "cree_le": maintenant(), "fiche": None}

    def action_offres(offres):
        offre = trouver(offres, identifiant, "Offre introuvable")
        if offre["statut"] not in ("acceptee", "refusee"):
            offre["statut"] = "entretien"

    def action_candidatures(donnees):
        candidature = entree_modifiable(donnees, identifiant)
        candidature["entretiens"].append(entretien)
        candidature["relance_le"] = None
        ajouter_evenement(candidature, "entretien", f"{TYPES[entretien['type']]} le {entretien['le'][:16].replace('T', ' à ')}")

    stockage.modifier("offres.json", action_offres)
    stockage.modifier("candidatures.json", action_candidatures)
    return entretien


@router.put("/api/offres/{identifiant}/entretiens/{entretien_id}")
def modifier_entretien(identifiant: str, entretien_id: str, entree: EntretienEntree):
    trouver_offre(identifiant)

    def action(donnees):
        entretien = trouver_entretien(donnees, identifiant, entretien_id)
        entretien.update(entree.model_dump())
        return entretien

    return stockage.modifier("candidatures.json", action)


@router.delete("/api/offres/{identifiant}/entretiens/{entretien_id}", status_code=204)
def supprimer_entretien(identifiant: str, entretien_id: str):
    trouver_offre(identifiant)

    def action(donnees):
        entretien = trouver_entretien(donnees, identifiant, entretien_id)
        donnees[identifiant]["entretiens"].remove(entretien)

    stockage.modifier("candidatures.json", action)
    return Response(status_code=204)


@router.post("/api/offres/{identifiant}/entretiens/{entretien_id}/fiche", status_code=202)
def demander_fiche(identifiant: str, entretien_id: str):
    trouver_offre(identifiant)
    trouver_entretien(stockage.lire("candidatures.json"), identifiant, entretien_id)
    return taches.demander("entretien", entretien_id, {"offre_id": identifiant})


@router.get("/api/entretiens")
def lister_entretiens():
    instant = datetime.now(timezone.utc)
    offres = {o["id"]: o for o in stockage.lire("offres.json")}
    resultat = []
    for offre_id, candidature in stockage.lire("candidatures.json").items():
        if offre_id not in offres:
            continue
        offre = {c: offres[offre_id][c] for c in ("id", "titre", "entreprise")}
        for entretien in lire_candidature({offre_id: candidature}, offre_id)["entretiens"]:
            fin = fin_entretien(entretien)
            if fin and fin > instant:
                resultat.append({**{c: v for c, v in entretien.items() if c != "fiche"}, "offre": offre})
    return sorted(resultat, key=lambda e: lire_date(e["le"]))


def echapper(texte: str) -> str:
    texte = texte.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return texte.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "\\n")


def plier(ligne: str) -> str:
    morceaux, courant = [], b""
    for caractere in ligne:
        octets = caractere.encode("utf-8")
        if len(courant) + len(octets) > 75:
            morceaux.append(courant)
            courant = b" "
        courant += octets
    morceaux.append(courant)
    return "\r\n".join(m.decode("utf-8") for m in morceaux)


def utc(instant: datetime) -> str:
    return instant.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def construire_ics(offre: dict, entretien: dict, instant: Optional[datetime] = None) -> bytes:
    debut = lire_date(entretien["le"])
    titre = f"Entretien – {offre['entreprise']}"
    description = "\n".join(
        ligne for ligne in (
            f"Poste : {offre['titre']}",
            f"Interlocuteur : {entretien['interlocuteur']}" if entretien["interlocuteur"] else "",
            f"Lien : {entretien['lien']}" if entretien["lien"] else "",
            f"Notes : {entretien['notes']}" if entretien["notes"] else "",
        ) if ligne
    )
    lignes = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//work-tracking//entretiens//FR",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:{entretien['id']}@work-tracking",
        f"DTSTAMP:{utc(instant or datetime.now(timezone.utc))}",
        f"DTSTART:{utc(debut)}",
        f"DTEND:{utc(debut + timedelta(minutes=entretien['duree_min']))}",
        f"SUMMARY:{echapper(titre)}",
    ]
    if entretien["lieu"] or entretien["lien"]:
        lignes.append(f"LOCATION:{echapper(entretien['lieu'] or entretien['lien'])}")
    lignes.append(f"DESCRIPTION:{echapper(description)}")
    for declencheur, quand in (("-P1D", "demain"), ("-PT1H", "dans une heure")):
        lignes += [
            "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{echapper(f'{titre} {quand}')}", f"TRIGGER:{declencheur}", "END:VALARM",
        ]
    lignes += ["END:VEVENT", "END:VCALENDAR"]
    return ("\r\n".join(plier(ligne) for ligne in lignes) + "\r\n").encode("utf-8")


@router.get("/api/offres/{identifiant}/entretiens/{entretien_id}/agenda.ics")
def lire_agenda(identifiant: str, entretien_id: str):
    offre = trouver_offre(identifiant)
    entretien = trouver_entretien(stockage.lire("candidatures.json"), identifiant, entretien_id)
    nom = documents.nettoyer_nom(f"Entretien - {offre['entreprise']}", "Entretien") + ".ics"
    return Response(
        content=construire_ics(offre, entretien),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": documents.entete_fichier(nom).replace("inline", "attachment", 1)},
    )


def contexte_entretien(tache: dict) -> dict:
    offre_id = tache["params"].get("offre_id", "")
    offre = trouver_offre(offre_id)
    entretien = trouver_entretien(stockage.lire("candidatures.json"), offre_id, tache["cible"])
    profil = stockage.lire("profil.json")
    lettre = stockage.lire("lettres.json").get(offre_id, {})
    infos = stockage.lire("parametres.json")["infos_candidat"]
    return {
        "offre": {
            "titre": offre["titre"], "entreprise": offre["entreprise"], "lieu": offre["lieu"], "type": offre["type"],
            "spontanee": offre["spontanee"], "description": sans_coordonnees(offre.get("description", ""), profil["nom"])[:4000],
        },
        "entretien": {**{c: entretien[c] for c in ("le", "duree_min", "type")}, "notes": sans_coordonnees(entretien["notes"], profil["nom"])},
        "cv": sans_coordonnees(lettre.get("cv") or profil["cv_modele"], profil["nom"])[:6000],
        "lettre": sans_coordonnees(lettre.get("lettre", ""), profil["nom"])[:4000],
        "competences": sans_coordonnees(infos.get("competences", ""), profil["nom"]),
        "projets": sans_coordonnees(infos.get("projets", ""), profil["nom"]),
        "date": datetime.now(timezone.utc).date().isoformat(),
    }


def appliquer_fiche(tache: dict, resultat: EntretienResultat) -> dict:
    offre_id = tache["params"].get("offre_id", "")

    def action(donnees):
        entretien = trouver_entretien(donnees, offre_id, tache["cible"])
        entretien["fiche"] = {**resultat.model_dump(), "le": maintenant()}

    try:
        stockage.modifier("candidatures.json", action)
    except HTTPException:
        raise HTTPException(status_code=404, detail="Entretien supprimé entre-temps")
    return {"entretien_id": tache["cible"]}


taches.declarer("entretien", contexte_entretien, EntretienResultat, appliquer_fiche)
