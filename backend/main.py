import asyncio
import io
import os
import re
import smtplib
import tempfile
import uuid
from contextlib import asynccontextmanager
from email.utils import make_msgid, parseaddr
from typing import Optional
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from pypdf import PdfReader

import boite
import documents
import stockage
from modeles import (
    AgentLettreEntree,
    BrouillonEntree,
    ContactEntree,
    EnvoiEntree,
    LettreEntree,
    ProfilEntree,
    OffreAgent,
    OffreManuelle,
    OffreModif,
    ParametresEntree,
    PasseEntree,
    RechercheEntree,
    normaliser_url,
)

@asynccontextmanager
async def duree_de_vie(_: FastAPI):
    tache = asyncio.create_task(boite.boucle())
    try:
        yield
    finally:
        tache.cancel()


app = FastAPI(title="Work-tracking", lifespan=duree_de_vie)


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
    ancien = {}

    def action(offres):
        offre = trouver(offres, identifiant, "Offre introuvable")
        ancien["statut"] = offre["statut"]
        offre.update(entree.model_dump(exclude_none=True))
        return offre

    offre = stockage.modifier("offres.json", action)
    if offre["statut"] != ancien["statut"]:
        stockage.modifier(
            "candidatures.json",
            lambda donnees: ajouter_evenement(entree_modifiable(donnees, identifiant), "statut", offre["statut"]),
        )
    return offre


@app.delete("/api/offres/{identifiant}", status_code=204)
def supprimer_offre(identifiant: str):
    def action(offres):
        offres.remove(trouver(offres, identifiant, "Offre introuvable"))

    stockage.modifier("offres.json", action)
    stockage.modifier("lettres.json", lambda lettres: lettres.pop(identifiant, None))
    stockage.modifier("candidatures.json", lambda donnees: donnees.pop(identifiant, None))
    return Response(status_code=204)


@app.post("/api/reinitialiser", status_code=204)
def reinitialiser():
    for nom in ("offres.json", "lettres.json", "candidatures.json"):
        stockage.modifier(nom, lambda donnees: donnees.clear())

    def action(recherche):
        defauts = stockage.DEFAUTS["recherche.json"]()
        for cle in ("derniere_passe", "passe_prise_le"):
            recherche[cle] = defauts[cle]

    stockage.modifier("recherche.json", action)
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


def vue_parametres() -> dict:
    return {**stockage.lire("parametres.json"), "defauts": stockage.parametres_defaut()}


@app.get("/api/parametres")
def lire_parametres():
    return vue_parametres()


def verifier_sources_exclues(parametres: dict) -> None:
    exclus = [e.split("/")[0] for e in parametres["sources_exclues"]]
    for source in parametres["sources"]:
        hote = source["url"].split("/")[0]
        if any(hote == e or hote.endswith("." + e) for e in exclus):
            raise HTTPException(
                status_code=422,
                detail=f"{source['nom']} ({source['url']}) est aussi dans les sites exclus : retire-le de l'une des deux listes.",
            )


@app.put("/api/parametres")
def modifier_parametres(entree: ParametresEntree):
    def action(parametres):
        fusion = {**parametres, **entree.model_dump(exclude_none=True)}
        verifier_sources_exclues(fusion)
        parametres.update(fusion)

    stockage.modifier("parametres.json", action)
    return vue_parametres()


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


DERNIER_APPEL = {"veille": None, "lettre": None}
PASSE_MAX = timedelta(minutes=45)


def signaler(agent: str):
    DERNIER_APPEL[agent] = maintenant()


@app.post("/api/agent/demande")
def prendre_demande():
    signaler("veille")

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
    signaler("veille")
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


def candidature_vide() -> dict:
    return {"brouillon": None, "envois": [], "reponses": [], "evenements": [], "relance_le": None}


def lire_candidature(donnees: dict, identifiant: str) -> dict:
    return {**candidature_vide(), **donnees.get(identifiant, {})}


def entree_modifiable(donnees: dict, identifiant: str) -> dict:
    entree = donnees.setdefault(identifiant, {})
    for cle, defaut in candidature_vide().items():
        entree.setdefault(cle, defaut)
    return entree


def ajouter_evenement(entree: dict, type_: str, texte: str, le: Optional[str] = None) -> None:
    entree["evenements"].append({"le": le or maintenant(), "type": type_, "texte": texte})


def reponse_humaine(candidature: dict) -> bool:
    return any(not r["automatique"] for r in candidature["reponses"])


def est_a_relancer(candidature: dict) -> bool:
    echeance = lire_date(candidature["relance_le"])
    return bool(candidature["envois"]) and echeance is not None and echeance <= datetime.now(timezone.utc) and not reponse_humaine(candidature)


def calculer_etape(statut: str, candidature: dict, lettre: dict) -> str:
    if statut in ("acceptee", "refusee", "ecartee"):
        return "terminee"
    if statut == "entretien":
        return "entretien"
    if reponse_humaine(candidature):
        return "reponse"
    if candidature["envois"]:
        return "a_relancer" if est_a_relancer(candidature) else "envoyee"
    if candidature["brouillon"] or lettre.get("statut") == "prete":
        return "brouillon"
    return "a_preparer"


def vue_candidature(identifiant: str, offre: dict, candidature: dict, lettre: dict) -> dict:
    return {
        "offre_id": identifiant,
        "brouillon": candidature["brouillon"],
        "envois": candidature["envois"],
        "reponses": candidature["reponses"],
        "evenements": candidature["evenements"],
        "relance_le": candidature["relance_le"],
        "a_relancer": est_a_relancer(candidature),
        "reponses_non_lues": sum(1 for r in candidature["reponses"] if not r["automatique"] and not r["vue"]),
        "etape": calculer_etape(offre["statut"], candidature, lettre),
    }


def candidature_de(identifiant: str) -> dict:
    offre = trouver_offre(identifiant)
    boite.migrer_anciens_envois()
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    return vue_candidature(identifiant, offre, lire_candidature(stockage.lire("candidatures.json"), identifiant), lettre)


@app.get("/api/offres/{identifiant}/candidature")
def lire_candidature_offre(identifiant: str):
    return candidature_de(identifiant)


@app.put("/api/offres/{identifiant}/candidature/brouillon")
def enregistrer_brouillon(identifiant: str, entree: BrouillonEntree):
    trouver_offre(identifiant)

    def action(donnees):
        candidature = entree_modifiable(donnees, identifiant)
        premier = not any(e["type"] == "brouillon" for e in candidature["evenements"])
        candidature["brouillon"] = {**entree.model_dump(), "maj_le": maintenant()}
        if premier:
            ajouter_evenement(candidature, "brouillon", "Brouillon enregistré")

    stockage.modifier("candidatures.json", action)
    return candidature_de(identifiant)


@app.post("/api/offres/{identifiant}/candidature/reponses/vues")
def marquer_reponses_vues(identifiant: str):
    trouver_offre(identifiant)

    def action(donnees):
        for reponse in entree_modifiable(donnees, identifiant)["reponses"]:
            reponse["vue"] = True

    stockage.modifier("candidatures.json", action)
    return candidature_de(identifiant)


@app.get("/api/candidatures")
def lister_candidatures():
    boite.migrer_anciens_envois()
    lettres = stockage.lire("lettres.json")
    donnees = stockage.lire("candidatures.json")
    resultat = []
    for offre in stockage.lire("offres.json"):
        identifiant = offre["id"]
        lettre = lettres.get(identifiant, {})
        candidature = lire_candidature(donnees, identifiant)
        if not (lettre.get("statut") == "prete" or candidature["brouillon"] or candidature["envois"]):
            continue
        vue = vue_candidature(identifiant, offre, candidature, lettre)
        envois = candidature["envois"]
        derniere = candidature["reponses"][-1] if candidature["reponses"] else None
        brouillon_maj = (candidature["brouillon"] or {}).get("maj_le")
        dates = [brouillon_maj, lettre.get("maj_le"), *(e["le"] for e in candidature["evenements"])]
        resultat.append({
            "offre": {c: offre.get(c, "") for c in ("id", "titre", "entreprise", "lieu", "type", "statut", "url")},
            "etape": vue["etape"],
            "brouillon_maj_le": brouillon_maj,
            "dernier_envoi_le": envois[-1]["le"] if envois else lettre.get("envoyee_le"),
            "envoyee_a": envois[-1]["a"] if envois else lettre.get("envoyee_a"),
            "nb_envois": len(envois),
            "nb_relances": sum(1 for e in envois if e["relance"]),
            "reponses_non_lues": vue["reponses_non_lues"],
            "derniere_reponse": {c: derniere[c] for c in ("le", "de", "objet", "extrait", "automatique")} if derniere else None,
            "relance_le": candidature["relance_le"],
            "a_relancer": vue["a_relancer"],
            "maj_le": max((d for d in dates if d), default=None),
        })
    resultat.sort(key=lambda c: c["maj_le"] or "", reverse=True)
    return resultat


TAILLE_CV_MAX = 5 * 1024 * 1024
LIMITE_ENVOIS = 20
DELAI_AGENT_MORT = timedelta(minutes=10)
DELAI_LETTRE_ORPHELINE = timedelta(seconds=660)
LETTRE_VIDE = {
    "statut": "aucune",
    "lettre": "",
    "cv": "",
    "lettre_modele": "",
    "cv_modele": "",
    "erreur": "",
    "demandee_le": None,
    "maj_le": None,
    "envoyee_le": None,
    "envoyee_a": None,
}


def chemin_pdf(prefixe: str) -> str:
    return os.path.join(stockage.dossier_donnees(), f"{prefixe}.pdf")


def chemin_cv() -> str:
    return chemin_pdf("cv")


def lire_modele_cv() -> Optional[bytes]:
    try:
        with open(chemin_cv(), "rb") as f:
            return f.read()
    except OSError:
        return None


def modele_cv_perime(modele: bytes, entree: dict) -> bool:
    return bool(entree.get("cv_hash")) and entree["cv_hash"] != documents.empreinte_cv(modele)


def ajuster_cv(identifiant: str) -> None:
    modele = lire_modele_cv()
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    cv = lettre.get("cv", "")
    if not modele or lettre.get("statut") != "prete" or not cv.strip() or modele_cv_perime(modele, lettre):
        return
    try:
        resultat = documents.cv_sur_modele(modele, cv.split("\n"))
    except Exception:
        return
    if resultat is None or "\n".join(resultat[1]) == cv:
        return
    corrige = "\n".join(resultat[1])

    def action(lettres):
        entree = lettres.get(identifiant)
        if entree and entree.get("statut") == "prete" and entree.get("cv") == cv:
            entree["cv"] = corrige

    stockage.modifier("lettres.json", action)


def vue_profil() -> dict:
    profil = stockage.lire("profil.json")
    return {
        "nom": profil["nom"],
        "lettre_modele": profil["lettre_modele"],
        "cv_modele": profil["cv_modele"],
        "cv_nom": profil["cv_nom"],
        "cv_le": profil["cv_le"],
        "cv_pdf": os.path.exists(chemin_cv()),
        "lettre_nom": profil.get("lettre_nom", ""),
        "lettre_le": profil.get("lettre_le"),
        "lettre_pdf": os.path.exists(chemin_pdf("lettre")),
        "expediteur": documents.expediteur(),
    }


def vue_lettre(entree: Optional[dict]) -> dict:
    return {cle: (entree or {}).get(cle, defaut) for cle, defaut in LETTRE_VIDE.items()}


def expirer_lettres_orphelines() -> None:
    limite = datetime.now(timezone.utc) - DELAI_LETTRE_ORPHELINE

    def orpheline(e):
        return e.get("statut") == "en_cours" and (lire_date(e.get("maj_le")) or limite) < limite

    if not any(orpheline(e) for e in stockage.lire("lettres.json").values()):
        return

    def action(lettres):
        for e in lettres.values():
            if orpheline(e):
                e.update(statut="erreur", erreur="Rédaction interrompue : relance-la.", jeton="", maj_le=maintenant())

    stockage.modifier("lettres.json", action)


def trouver_offre(identifiant: str) -> dict:
    return trouver(stockage.lire("offres.json"), identifiant, "Offre introuvable")


@app.get("/api/profil")
def lire_profil():
    return vue_profil()


@app.put("/api/profil")
def modifier_profil(entree: ProfilEntree):
    stockage.modifier("profil.json", lambda profil: profil.update(entree.model_dump()))
    return vue_profil()


def enregistrer_pdf(prefixe: str, defaut: str, nom: str, contenu: bytes) -> dict:
    try:
        pages = PdfReader(io.BytesIO(contenu)).pages
        extrait = documents.normaliser_espacement("\n".join(page.extract_text() or "" for page in pages)).strip()
    except Exception:
        raise HTTPException(status_code=400, detail="PDF illisible")
    if prefixe == "cv":
        textes = documents.textes_des_blocs(contenu)
        if textes:
            extrait = "\n".join(textes)
    os.makedirs(stockage.dossier_donnees(), exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=stockage.dossier_donnees(), delete=False, suffix=".tmp") as f:
        f.write(contenu)
    os.replace(f.name, chemin_pdf(prefixe))

    def action(profil):
        profil[f"{prefixe}_nom"] = documents.nettoyer_nom(nom, defaut)
        profil[f"{prefixe}_le"] = maintenant()
        if extrait:
            profil[f"{prefixe}_modele"] = extrait[:15000]

    stockage.modifier("profil.json", action)
    return vue_profil()


async def recevoir_pdf(request: Request, prefixe: str, defaut: str, nom: str):
    if int(request.headers.get("content-length") or 0) > TAILLE_CV_MAX:
        raise HTTPException(status_code=413, detail="PDF trop gros (5 Mo maximum)")
    contenu = await request.body()
    if len(contenu) > TAILLE_CV_MAX:
        raise HTTPException(status_code=413, detail="PDF trop gros (5 Mo maximum)")
    if not contenu.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Le fichier doit être un PDF")
    return await run_in_threadpool(enregistrer_pdf, prefixe, defaut, nom, contenu)


def servir_pdf(prefixe: str, defaut: str, absent: str) -> Response:
    try:
        with open(chemin_pdf(prefixe), "rb") as f:
            contenu = f.read()
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=absent)
    nom = stockage.lire("profil.json").get(f"{prefixe}_nom") or defaut
    return Response(contenu, media_type="application/pdf", headers={"Content-Disposition": documents.entete_fichier(nom)})


@app.put("/api/profil/cv")
async def envoyer_cv(request: Request, nom: str = ""):
    return await recevoir_pdf(request, "cv", "CV.pdf", nom)


@app.get("/api/profil/cv")
def lire_cv():
    return servir_pdf("cv", "CV.pdf", "Aucun CV enregistré")


@app.put("/api/profil/lettre")
async def envoyer_lettre_modele(request: Request, nom: str = ""):
    return await recevoir_pdf(request, "lettre", "Lettre.pdf", nom)


@app.get("/api/profil/lettre")
def lire_lettre_modele():
    return servir_pdf("lettre", "Lettre.pdf", "Aucune lettre enregistrée")


@app.get("/api/offres/{identifiant}/lettre")
def lire_lettre(identifiant: str):
    trouver_offre(identifiant)
    expirer_lettres_orphelines()
    return vue_lettre(stockage.lire("lettres.json").get(identifiant))


@app.post("/api/offres/{identifiant}/lettre")
def demander_lettre(identifiant: str):
    trouver_offre(identifiant)
    profil = stockage.lire("profil.json")
    if not profil["lettre_modele"].strip() and not profil["cv_modele"].strip():
        raise HTTPException(status_code=400, detail="Dépose au moins ton CV ou ta lettre de motivation")

    def action(lettres):
        maintenant_iso = maintenant()
        entree = lettres.setdefault(identifiant, {})
        entree.update(
            statut="demandee",
            jeton=uuid.uuid4().hex,
            lettre="",
            cv="",
            lettre_modele=profil["lettre_modele"],
            cv_modele=profil["cv_modele"],
            erreur="",
            demandee_le=maintenant_iso,
            maj_le=maintenant_iso,
        )
        return vue_lettre(entree)

    return stockage.modifier("lettres.json", action)


@app.post("/api/offres/{identifiant}/lettre/annuler")
def annuler_lettre(identifiant: str):
    trouver_offre(identifiant)

    def action(lettres):
        entree = lettres.get(identifiant)
        if entree is None or entree.get("statut") not in ("demandee", "en_cours"):
            raise HTTPException(status_code=409, detail="Aucune rédaction en cours pour cette offre")
        entree.update(statut="erreur", erreur="Annulée depuis l'app", jeton="", maj_le=maintenant())
        return vue_lettre(entree)

    return stockage.modifier("lettres.json", action)


@app.put("/api/offres/{identifiant}/lettre")
def modifier_lettre(identifiant: str, entree: LettreEntree):
    trouver_offre(identifiant)

    def action(lettres):
        lettre = lettres.setdefault(identifiant, {})
        if lettre.get("statut") in ("demandee", "en_cours"):
            raise HTTPException(status_code=409, detail="La lettre est en cours d'écriture")
        lettre.update(statut="prete", lettre=entree.lettre, cv=entree.cv, erreur="", maj_le=maintenant())
        return vue_lettre(lettre)

    stockage.modifier("lettres.json", action)
    ajuster_cv(identifiant)
    return vue_lettre(stockage.lire("lettres.json").get(identifiant))


def pdf_reponse(contenu: bytes, nom: str) -> Response:
    return Response(contenu, media_type="application/pdf", headers={"Content-Disposition": documents.entete_fichier(nom)})


def pdf_lettre_offre(identifiant: str) -> tuple[bytes, str]:
    offre = trouver_offre(identifiant)
    texte = stockage.lire("lettres.json").get(identifiant, {}).get("lettre", "")
    if not texte.strip():
        raise HTTPException(status_code=404, detail="Aucune lettre pour cette offre")
    nom = documents.nettoyer_nom(f"Lettre de motivation - {offre['entreprise']}", "Lettre de motivation") + ".pdf"
    try:
        with open(chemin_pdf("lettre"), "rb") as f:
            modele = f.read()
    except OSError:
        modele = None
    return documents.pdf_lettre(texte, modele, offre.get("entreprise", ""), offre.get("lieu", "")), nom


def pdf_cv_offre(identifiant: str) -> tuple[bytes, str]:
    offre = trouver_offre(identifiant)
    entree = stockage.lire("lettres.json").get(identifiant, {})
    texte = entree.get("cv", "")
    if not texte.strip():
        raise HTTPException(status_code=404, detail="Aucun CV adapté pour cette offre")
    nom_profil = stockage.lire("profil.json")["nom"] or "CV"
    nom = documents.nettoyer_nom(f"CV - {nom_profil} - {offre['entreprise']}", "CV") + ".pdf"
    modele = lire_modele_cv()
    if modele and modele_cv_perime(modele, entree):
        if entree.get("cv_blocs") and texte == "\n".join(entree["cv_blocs"]):
            return modele, nom
        modele = None
    return documents.pdf_cv_adapte(texte, modele), nom


@app.get("/api/offres/{identifiant}/lettre.pdf")
def lire_lettre_pdf(identifiant: str):
    return pdf_reponse(*pdf_lettre_offre(identifiant))


@app.get("/api/offres/{identifiant}/cv.pdf")
def lire_cv_pdf(identifiant: str):
    return pdf_reponse(*pdf_cv_offre(identifiant))


@app.post("/api/offres/{identifiant}/envoyer")
def envoyer_candidature(identifiant: str, entree: EnvoiEntree):
    trouver_offre(identifiant)
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    if lettre.get("statut") in ("demandee", "en_cours"):
        raise HTTPException(status_code=409, detail="La lettre est en cours d'écriture")
    if not lettre.get("lettre", "").strip():
        raise HTTPException(status_code=400, detail="Aucune lettre à envoyer")
    boite.migrer_anciens_envois()
    precedents = lire_candidature(stockage.lire("candidatures.json"), identifiant)["envois"]
    if entree.relance and not precedents:
        raise HTTPException(status_code=409, detail="Aucun envoi à relancer")
    pdf_de_la_lettre, nom_lettre = pdf_lettre_offre(identifiant)
    if entree.cv == "adapte":
        pdf_du_cv, nom_cv = pdf_cv_offre_ou_400(identifiant)
    else:
        try:
            with open(chemin_cv(), "rb") as f:
                pdf_du_cv = f.read()
        except FileNotFoundError:
            raise HTTPException(status_code=400, detail="Aucun CV d'origine enregistré")
        nom_cv = stockage.lire("profil.json")["cv_nom"] or "CV.pdf"
    config = documents.configuration_smtp()
    if config is None:
        raise HTTPException(status_code=503, detail="Envoi non configuré")
    profil = stockage.lire("profil.json")
    creneau = maintenant()
    message_id = make_msgid(domain=parseaddr(config["expediteur"])[1].rpartition("@")[2] or None)
    references = (precedents[0].get("message_id") or None) if entree.relance else None

    def reserver(profil):
        limite = datetime.now(timezone.utc) - timedelta(hours=24)
        profil["envois"] = [d for d in profil["envois"] if (lire_date(d) or limite) > limite]
        if len(profil["envois"]) >= LIMITE_ENVOIS:
            raise HTTPException(status_code=429, detail="Limite de 20 envois par 24 h atteinte")
        profil["envois"].append(creneau)

    def liberer(profil):
        if creneau in profil["envois"]:
            profil["envois"].remove(creneau)

    stockage.modifier("profil.json", reserver)
    try:
        documents.envoyer_mail(
            config, profil["nom"], entree.a, entree.objet, entree.corps,
            [(nom_lettre, pdf_de_la_lettre), (nom_cv, pdf_du_cv)],
            message_id=message_id, references=references,
        )
    except (smtplib.SMTPException, OSError, ValueError) as e:
        stockage.modifier("profil.json", liberer)
        raise HTTPException(status_code=502, detail=f"Envoi impossible : {str(e)[:200] or type(e).__name__}")
    envoyee_le = maintenant()

    def action_lettres(lettres):
        lettres.setdefault(identifiant, {}).update(envoyee_le=envoyee_le, envoyee_a=entree.a)

    def action_offres(offres):
        offre = trouver(offres, identifiant, "Offre introuvable")
        if offre["statut"] in ("nouvelle", "enregistree"):
            offre["statut"] = "postulee"
        return offre["statut"]

    def action_candidatures(donnees):
        candidature = entree_modifiable(donnees, identifiant)
        candidature["envois"].append({
            "le": envoyee_le, "a": entree.a, "objet": entree.objet, "corps": entree.corps,
            "cv": entree.cv, "relance": entree.relance, "message_id": message_id,
        })
        candidature["brouillon"] = None
        relances = sum(1 for e in candidature["envois"] if e["relance"])
        candidature["relance_le"] = (
            (datetime.fromisoformat(envoyee_le) + timedelta(days=boite.jours_relance())).isoformat()
            if relances < boite.relances_max() else None
        )
        ajouter_evenement(candidature, "relance" if entree.relance else "envoi", f"À {entree.a}", envoyee_le)

    stockage.modifier("lettres.json", action_lettres)
    stockage.modifier("candidatures.json", action_candidatures)
    statut_offre = stockage.modifier("offres.json", action_offres)
    return {"envoyee_le": envoyee_le, "envoyee_a": entree.a, "statut_offre": statut_offre}


def pdf_cv_offre_ou_400(identifiant: str) -> tuple[bytes, str]:
    try:
        return pdf_cv_offre(identifiant)
    except HTTPException:
        raise HTTPException(status_code=400, detail="Aucun CV adapté à envoyer")


@app.post("/api/agent/lettre/demande")
def prendre_demande_lettre():
    signaler("lettre")
    expirer_lettres_orphelines()
    offres = {o["id"]: o for o in stockage.lire("offres.json")}
    profil = stockage.lire("profil.json")
    modele_ia = stockage.lire("parametres.json")["modele_lettres"]

    def action(lettres):
        limite = datetime.now(timezone.utc) - DELAI_AGENT_MORT
        candidates = [
            (e.get("demandee_le") or "", i)
            for i, e in lettres.items()
            if e.get("statut") == "demandee"
            or (e.get("statut") == "en_cours" and (lire_date(e.get("maj_le")) or limite) <= limite)
        ]
        for _, identifiant in sorted(candidates):
            if identifiant not in offres:
                del lettres[identifiant]
                continue
            entree = lettres[identifiant]
            entree.update(statut="en_cours", jeton=uuid.uuid4().hex, maj_le=maintenant(), commencee_le=maintenant())
            modele = lire_modele_cv()
            textes = documents.textes_des_blocs(modele) if modele else None
            if textes:
                entree.update(cv_blocs=textes, cv_modele="\n".join(textes), cv_hash=documents.empreinte_cv(modele))
            else:
                entree.pop("cv_blocs", None)
                entree.pop("cv_hash", None)
            offre = offres[identifiant]
            return {
                "demandee": True,
                "offre_id": identifiant,
                "jeton": entree["jeton"],
                "date": documents.date_en_francais(datetime.now().date()),
                "nom": profil["nom"],
                "modele_ia": modele_ia,
                "offre": {c: offre.get(c, "") for c in ("titre", "entreprise", "lieu", "type", "teletravail", "description", "url")},
                "lettre_modele": entree["lettre_modele"],
                "cv_modele": "\n".join(f"B{n}: {t}" for n, t in enumerate(textes, 1)) if textes else entree["cv_modele"],
            }
        return {"demandee": False}

    return stockage.modifier("lettres.json", action)


@app.put("/api/agent/lettre/{offre_id}")
def enregistrer_lettre_agent(offre_id: str, entree: AgentLettreEntree):
    def action(lettres):
        lettre = lettres.get(offre_id)
        if lettre is None or lettre.get("jeton") != entree.jeton or lettre.get("statut") not in ("demandee", "en_cours"):
            raise HTTPException(status_code=409, detail="Demande remplacée ou supprimée")
        if entree.brut or entree.statut == "prete":
            lettre["lettre"], lettre["cv"] = documents.decouper(entree.brut)
            if lettre.get("cv_blocs"):
                lettre["cv"] = documents.cv_depuis_blocs(lettre["cv_blocs"], lettre["cv"], entree.statut == "prete")
        lettre["statut"] = entree.statut
        lettre["erreur"] = entree.erreur
        if entree.statut == "prete" and not lettre["lettre"]:
            lettre["statut"] = "erreur"
            lettre["erreur"] = "Réponse vide de Claude"
        lettre["maj_le"] = maintenant()
        return lettre["statut"] == "prete" and lettre["cv"]

    cv = stockage.modifier("lettres.json", action)
    if entree.statut == "prete":
        ajuster_cv(offre_id)
    premiere = cv.split("\n", 1)[0] if cv else ""
    if premiere.startswith("# ") and premiere[2:].strip():
        nom = premiere[2:].strip()[:200]

        def action_nom(profil):
            if not profil["nom"].strip():
                profil["nom"] = nom

        stockage.modifier("profil.json", action_nom)
    return {"ok": True}


@app.get("/api/activite")
def lire_activite():
    expirer_lettres_orphelines()
    recherche = stockage.lire("recherche.json")
    prise = lire_date(recherche["passe_prise_le"])
    derniere = recherche["derniere_passe"]
    fin = lire_date(derniere.get("le") if isinstance(derniere, dict) else None)
    etat, depuis = "repos", None
    if recherche["demande_en_attente"]:
        etat = "demandee"
    elif prise and datetime.now(timezone.utc) - prise <= PASSE_MAX and (not fin or prise > fin):
        etat, depuis = "en_cours", recherche["passe_prise_le"]

    offres = {o["id"]: o for o in stockage.lire("offres.json")}
    lettres = []
    for identifiant, e in stockage.lire("lettres.json").items():
        statut = e.get("statut")
        if statut not in ("demandee", "en_cours") or identifiant not in offres:
            continue
        depuis_lettre = e.get("demandee_le") if statut == "demandee" else e.get("commencee_le") or e.get("demandee_le")
        lettres.append({
            "offre_id": identifiant,
            "titre": offres[identifiant].get("titre", ""),
            "entreprise": offres[identifiant].get("entreprise", ""),
            "statut": statut,
            "depuis": depuis_lettre,
            "texte_recu": bool(e.get("lettre") or e.get("cv")),
        })
    lettres.sort(key=lambda l: l["depuis"] or "")
    return {"recherche": {"etat": etat, "depuis": depuis}, "lettres": lettres, "agents": dict(DERNIER_APPEL), "boite": boite.etat()}
