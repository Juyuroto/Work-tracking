import uuid
from typing import Optional
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError

import stockage
from modeles import (
    ContactEntree,
    OffreAgent,
    OffreManuelle,
    OffreModif,
    PasseEntree,
    RechercheEntree,
    normaliser_url,
)

app = FastAPI(title="Work-Tracking")


@app.exception_handler(RequestValidationError)
async def erreur_validation(_: Request, exc: RequestValidationError):
    messages = []
    for e in exc.errors():
        champ = ".".join(str(p) for p in e["loc"] if p != "body")
        messages.append(f"{champ} : {e['msg']}" if champ else e["msg"])
    return JSONResponse(status_code=422, content={"detail": " ; ".join(messages) or "Requête invalide"})


def maintenant() -> str:
    return datetime.now(timezone.utc).isoformat()


def nouvelle_offre(entree, statut: str) -> dict:
    offre = entree.model_dump(mode="json", exclude={"statut"})
    offre.update(id=uuid.uuid4().hex, trouvee_le=maintenant(), statut=statut, notes="")
    return offre


def trouver(liste: list, identifiant: str, message: str) -> dict:
    for element in liste:
        if element["id"] == identifiant:
            return element
    raise HTTPException(status_code=404, detail=message)


@app.get("/api/offres")
def lister_offres():
    return sorted(stockage.lire("offres.json"), key=lambda o: o["trouvee_le"], reverse=True)


@app.post("/api/offres", status_code=201)
def ajouter_offre(entree: OffreManuelle):
    def action(offres):
        cle = normaliser_url(entree.url)
        if any(normaliser_url(o["url"]) == cle for o in offres):
            raise HTTPException(status_code=409, detail="Une offre avec cette URL existe déjà")
        offre = nouvelle_offre(entree, entree.statut)
        offres.append(offre)
        return offre

    return stockage.modifier("offres.json", action)


@app.patch("/api/offres/{identifiant}")
def modifier_offre(identifiant: str, entree: OffreModif):
    def action(offres):
        offre = trouver(offres, identifiant, "Offre introuvable")
        offre.update(entree.model_dump(exclude_none=True))
        return offre

    return stockage.modifier("offres.json", action)


@app.delete("/api/offres/{identifiant}", status_code=204)
def supprimer_offre(identifiant: str):
    def action(offres):
        offres.remove(trouver(offres, identifiant, "Offre introuvable"))

    stockage.modifier("offres.json", action)
    return Response(status_code=204)


@app.get("/api/contacts")
def lister_contacts():
    return sorted(stockage.lire("contacts.json"), key=lambda c: c["nom"].lower())


@app.post("/api/contacts", status_code=201)
def ajouter_contact(entree: ContactEntree):
    contact = entree.model_dump()
    contact.update(id=uuid.uuid4().hex, cree_le=maintenant())
    stockage.modifier("contacts.json", lambda contacts: contacts.append(contact))
    return contact


@app.put("/api/contacts/{identifiant}")
def remplacer_contact(identifiant: str, entree: ContactEntree):
    def action(contacts):
        contact = trouver(contacts, identifiant, "Contact introuvable")
        contact.update(entree.model_dump())
        return contact

    return stockage.modifier("contacts.json", action)


@app.delete("/api/contacts/{identifiant}", status_code=204)
def supprimer_contact(identifiant: str):
    def action(contacts):
        contacts.remove(trouver(contacts, identifiant, "Contact introuvable"))

    stockage.modifier("contacts.json", action)
    return Response(status_code=204)


@app.get("/api/recherche")
def lire_recherche():
    return stockage.lire("recherche.json")


@app.put("/api/recherche")
def modifier_recherche(entree: RechercheEntree):
    def action(recherche):
        recherche.update(entree.model_dump(exclude_none=True))
        return recherche

    return stockage.modifier("recherche.json", action)


@app.post("/api/recherche/lancer")
def lancer_recherche():
    def action(recherche):
        recherche["demande_en_attente"] = True
        return recherche

    return stockage.modifier("recherche.json", action)


@app.post("/api/recherche/annuler")
def annuler_recherche():
    def action(recherche):
        recherche["demande_en_attente"] = False
        recherche["annulation_demandee"] = True
        return recherche

    return stockage.modifier("recherche.json", action)


def lire_date(valeur) -> Optional[datetime]:
    try:
        date = datetime.fromisoformat(valeur)
    except (TypeError, ValueError):
        return None
    return date if date.tzinfo else date.replace(tzinfo=timezone.utc)


def passe_due(recherche: dict) -> bool:
    intervalle = recherche["intervalle_heures"]
    if intervalle <= 0 or not recherche["domaine"].strip():
        return False
    derniere = recherche["derniere_passe"]
    dates = [lire_date(derniere.get("le") if isinstance(derniere, dict) else None), lire_date(recherche["passe_prise_le"])]
    dates = [d for d in dates if d]
    if not dates:
        return True
    return datetime.now(timezone.utc) - max(dates) >= timedelta(hours=intervalle)


@app.post("/api/agent/demande")
def prendre_demande():
    def action(recherche):
        demandee = bool(recherche["demande_en_attente"]) or passe_due(recherche)
        recherche["demande_en_attente"] = False
        if demandee:
            recherche["passe_prise_le"] = maintenant()
            recherche["annulation_demandee"] = False
        return {"demandee": demandee}

    return stockage.modifier("recherche.json", action)


@app.get("/api/agent/annulation")
def lire_annulation():
    return {"annulee": bool(stockage.lire("recherche.json")["annulation_demandee"])}


@app.post("/api/agent/passe")
def enregistrer_passe(entree: PasseEntree):
    ajoutees = 0

    def action_offres(offres):
        nonlocal ajoutees
        connues = {normaliser_url(o["url"]) for o in offres}
        for brute in entree.offres:
            try:
                offre = OffreAgent.model_validate(brute)
            except ValidationError:
                continue
            cle = normaliser_url(offre.url)
            if cle in connues:
                continue
            connues.add(cle)
            offres.append(nouvelle_offre(offre, "nouvelle"))
            ajoutees += 1

    def action_recherche(recherche):
        recherche["annulation_demandee"] = False
        recherche["derniere_passe"] = {
            "le": maintenant(),
            "statut": entree.statut,
            "ajoutees": ajoutees,
            "resume": entree.resume,
        }

    stockage.modifier("offres.json", action_offres)
    stockage.modifier("recherche.json", action_recherche)
    return {"ajoutees": ajoutees, "ignorees": len(entree.offres) - ajoutees}
