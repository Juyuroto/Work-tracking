import asyncio
import io
import os
import re
import secrets
import smtplib
import tempfile
import uuid
from contextlib import asynccontextmanager
from email.utils import make_msgid, parseaddr
from typing import Optional
from urllib.parse import urlsplit
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from pypdf import PdfReader

import boite
import documents
import github
import stockage
from modeles import (
    AgentFormulaireEntree,
    AgentLettreEntree,
    BrouillonEntree,
    ChampsFormulaireEntree,
    CompteEntree,
    ContactEntree,
    EnvoiEntree,
    GithubEntree,
    LettreEntree,
    ProfilEntree,
    ValiderEntree,
    OffreAgent,
    OffreManuelle,
    OffreModif,
    ParametresEntree,
    PasseEntree,
    RechercheEntree,
    normaliser_domaine,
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


@app.middleware("http")
async def refuser_inter_sites(request: Request, appel):
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("sec-fetch-site") in ("cross-site", "same-site"):
        return JSONResponse(status_code=403, content={"detail": "Requête refusée"})
    return await appel(request)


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
        if offre["statut"] == "enregistree":
            declencher_formulaire(offre)
    return offre


@app.delete("/api/offres/{identifiant}", status_code=204)
def supprimer_offre(identifiant: str):
    def action(offres):
        offres.remove(trouver(offres, identifiant, "Offre introuvable"))

    stockage.modifier("offres.json", action)
    stockage.modifier("lettres.json", lambda lettres: lettres.pop(identifiant, None))
    stockage.modifier("candidatures.json", lambda donnees: donnees.pop(identifiant, None))
    supprimer_formulaires([identifiant])
    return Response(status_code=204)


@app.post("/api/reinitialiser", status_code=204)
def reinitialiser():
    for nom in ("offres.json", "lettres.json", "candidatures.json"):
        stockage.modifier(nom, lambda donnees: donnees.clear())
    supprimer_formulaires(None)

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
        if "infos_candidat" in fusion and entree.infos_candidat is not None:
            fusion["infos_candidat"] = {**stockage.parametres_defaut()["infos_candidat"], **parametres.get("infos_candidat", {}), **fusion["infos_candidat"]}
        verifier_sources_exclues(fusion)
        parametres.update(fusion)

    stockage.modifier("parametres.json", action)
    if entree.sites_carrieres is not None:
        urls = {s.url for s in entree.sites_carrieres}
        stockage.modifier("comptes.json", lambda comptes: [comptes.pop(d) for d in list(comptes) if d not in urls])
    return vue_parametres()


@app.get("/api/sites-carrieres/comptes")
def lister_comptes():
    return [{"domaine": d, "identifiant": c["identifiant"]} for d, c in stockage.lire("comptes.json").items()]


@app.put("/api/sites-carrieres/comptes", status_code=204)
def enregistrer_compte(entree: CompteEntree):
    if entree.domaine not in [s["url"] for s in stockage.lire("parametres.json")["sites_carrieres"]]:
        raise HTTPException(status_code=422, detail="Site carrière inconnu")

    def action(comptes):
        mot_de_passe = entree.mot_de_passe or comptes.get(entree.domaine, {}).get("mot_de_passe")
        if not mot_de_passe:
            raise HTTPException(status_code=422, detail="mot_de_passe : requis")
        comptes[entree.domaine] = {"identifiant": entree.identifiant, "mot_de_passe": mot_de_passe}

    stockage.modifier("comptes.json", action)
    return Response(status_code=204)


@app.delete("/api/sites-carrieres/comptes", status_code=204)
def supprimer_compte(domaine: str = ""):
    try:
        cle = normaliser_domaine(domaine)
    except ValueError:
        return Response(status_code=204)
    stockage.modifier("comptes.json", lambda comptes: comptes.pop(cle, None))
    return Response(status_code=204)


@app.get("/api/agent/formulaire/compte")
def lire_compte_agent(domaine: str = "", jeton: str = ""):
    introuvable = HTTPException(status_code=404, detail="Introuvable")
    if not jeton or not any(
        e.get("statut") in ("en_preparation", "en_envoi") and secrets.compare_digest(str(e.get("jeton") or ""), jeton)
        for e in stockage.lire("formulaires.json").values()
    ):
        raise introuvable
    try:
        cle = normaliser_domaine(domaine)
    except ValueError:
        raise introuvable
    if not any(s["url"] == cle and s.get("active") and s.get("compte") for s in stockage.lire("parametres.json")["sites_carrieres"]):
        raise introuvable
    compte = stockage.lire("comptes.json").get(cle)
    if not compte:
        raise introuvable
    return JSONResponse(compte, headers={"Cache-Control": "no-store"})


@app.post("/api/parametres/github/projets")
def projets_github(entree: GithubEntree):
    try:
        pseudo = github.extraire_pseudo(entree.github)
    except ValueError:
        raise HTTPException(status_code=422, detail=github.MESSAGE_INVALIDE)
    return github.projets_depuis(pseudo)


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


DERNIER_APPEL = {"veille": None, "lettre": None, "formulaire": None}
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
    return any(e.get("canal") != "formulaire" for e in candidature["envois"]) and echeance is not None and echeance <= datetime.now(timezone.utc) and not reponse_humaine(candidature)


def calculer_etape(statut: str, candidature: dict, lettre: dict, formulaire: dict) -> str:
    if statut in ("acceptee", "refusee", "ecartee"):
        return "terminee"
    if statut == "entretien":
        return "entretien"
    if reponse_humaine(candidature):
        return "reponse"
    if candidature["envois"]:
        return "a_relancer" if est_a_relancer(candidature) else "envoyee"
    if candidature["brouillon"] or lettre.get("statut") == "prete" or formulaire.get("statut") == "a_valider":
        return "brouillon"
    return "a_preparer"


def vue_candidature(identifiant: str, offre: dict, candidature: dict, lettre: dict, formulaire: dict) -> dict:
    return {
        "offre_id": identifiant,
        "brouillon": candidature["brouillon"],
        "envois": candidature["envois"],
        "reponses": candidature["reponses"],
        "evenements": candidature["evenements"],
        "relance_le": candidature["relance_le"],
        "a_relancer": est_a_relancer(candidature),
        "reponses_non_lues": sum(1 for r in candidature["reponses"] if not r["automatique"] and not r["vue"]),
        "etape": calculer_etape(offre["statut"], candidature, lettre, formulaire),
    }


def candidature_de(identifiant: str) -> dict:
    offre = trouver_offre(identifiant)
    boite.migrer_anciens_envois()
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    expirer_formulaires_orphelins()
    formulaire = stockage.lire("formulaires.json").get(identifiant, {})
    return vue_candidature(identifiant, offre, lire_candidature(stockage.lire("candidatures.json"), identifiant), lettre, formulaire)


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
    expirer_formulaires_orphelins()
    lettres = stockage.lire("lettres.json")
    formulaires = stockage.lire("formulaires.json")
    donnees = stockage.lire("candidatures.json")
    resultat = []
    for offre in stockage.lire("offres.json"):
        identifiant = offre["id"]
        lettre = lettres.get(identifiant, {})
        formulaire = formulaires.get(identifiant, {})
        candidature = lire_candidature(donnees, identifiant)
        if not (
            lettre.get("statut") == "prete" or candidature["brouillon"] or candidature["envois"]
            or formulaire.get("statut") not in (None, "annule")
        ):
            continue
        vue = vue_candidature(identifiant, offre, candidature, lettre, formulaire)
        envois = candidature["envois"]
        derniere = candidature["reponses"][-1] if candidature["reponses"] else None
        brouillon_maj = (candidature["brouillon"] or {}).get("maj_le")
        dates = [brouillon_maj, lettre.get("maj_le"), formulaire.get("maj_le"), *(e["le"] for e in candidature["evenements"])]
        resultat.append({
            "offre": {c: offre.get(c, "") for c in ("id", "titre", "entreprise", "lieu", "type", "statut", "url")},
            "etape": vue["etape"],
            "formulaire_statut": formulaire.get("statut"),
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
def lire_lettre_pdf(identifiant: str, repli: int = 0):
    if not repli:
        return pdf_reponse(*pdf_lettre_offre(identifiant))
    trouver_offre(identifiant)
    try:
        return pdf_reponse(*pdf_lettre_offre(identifiant))
    except HTTPException as e:
        if e.status_code != 404:
            raise
    return servir_pdf("lettre", "Lettre.pdf", "Aucune lettre pour cette offre")


@app.get("/api/offres/{identifiant}/cv.pdf")
def lire_cv_pdf(identifiant: str, repli: int = 0):
    if not repli:
        return pdf_reponse(*pdf_cv_offre(identifiant))
    trouver_offre(identifiant)
    try:
        return pdf_reponse(*pdf_cv_offre(identifiant))
    except HTTPException as e:
        if e.status_code != 404:
            raise
    return servir_pdf("cv", "CV.pdf", "Aucun CV pour cette offre")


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
    if not entree.relance and stockage.lire("formulaires.json").get(identifiant, {}).get("statut") in FORMULAIRE_PARTI:
        raise HTTPException(status_code=409, detail=MESSAGE_DEJA_POSTULE)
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

    def action_formulaires(formulaires):
        formulaire = formulaires.get(identifiant)
        if formulaire and formulaire["statut"] in ("a_preparer", "en_preparation", "a_valider", "a_finir"):
            formulaire.update(statut="annule", jeton="", maj_le=maintenant())

    stockage.modifier("lettres.json", action_lettres)
    stockage.modifier("candidatures.json", action_candidatures)
    if not entree.relance:
        stockage.modifier("formulaires.json", action_formulaires)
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
    parametres_lettre = stockage.lire("parametres.json")
    modele_ia = parametres_lettre["modele_lettres"]
    infos = parametres_lettre.get("infos_candidat", {})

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
                "offre": {c: offre.get(c, "") for c in ("titre", "entreprise", "lieu", "type", "teletravail", "description", "url", "notes")},
                "competences": infos.get("competences", ""),
                "projets": infos.get("projets", ""),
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


DELAI_FORMULAIRE_ORPHELIN = timedelta(minutes=20)
DELAI_LETTRE_ATTENDUE = timedelta(minutes=15)
TAILLE_CAPTURE_MAX = 5 * 1024 * 1024
SIGNATURE_PNG = b"\x89PNG\r\n\x1a\n"
FORMULAIRE_INTERNE = ("prise", "commencee_le", "champs_precedents")


def hote_et_chemin(url: str) -> tuple[str, str]:
    morceaux = urlsplit(url.strip())
    return re.sub(r"^www\.", "", (morceaux.hostname or "").lower()), morceaux.path.rstrip("/")


def site_carriere_de(url: str) -> Optional[dict]:
    hote, chemin = hote_et_chemin(url)
    for site in stockage.lire("parametres.json")["sites_carrieres"]:
        domaine, _, base = site["url"].partition("/")
        if (hote == domaine or hote.endswith("." + domaine)) and (not base or chemin == "/" + base or chemin.startswith("/" + base + "/")):
            return site
    return None


def site_carriere_active(url: str):
    site = site_carriere_de(url)
    return site if site and site.get("active") else ""


def chemin_capture(identifiant: str, type_: str) -> str:
    return os.path.join(stockage.dossier_donnees(), f"formulaire-{identifiant}-{type_}.png")


def effacer_captures(identifiant: str) -> None:
    for type_ in ("preparation", "envoi"):
        try:
            os.remove(chemin_capture(identifiant, type_))
        except OSError:
            pass


def supprimer_formulaires(identifiants: Optional[list]) -> None:
    def action(formulaires):
        cibles = list(formulaires) if identifiants is None else identifiants
        for identifiant in cibles:
            formulaires.pop(identifiant, None)
        return cibles

    for identifiant in stockage.modifier("formulaires.json", action):
        effacer_captures(identifiant)


def champs_avec_etape(champs: list) -> list:
    return [{**c, "etape": c.get("etape", 1)} for c in champs]


def champs_repondus(entree: dict) -> list:
    repondus = [
        c for c in entree.get("champs", [])
        if not c.get("a_completer") and (c.get("valeur") not in (None, "") or c.get("fichier"))
    ]
    return champs_avec_etape(repondus) or entree.get("champs_precedents", [])


def vue_formulaire(entree: Optional[dict]) -> dict:
    if not entree:
        return {"statut": "aucun"}
    vue = {c: v for c, v in entree.items() if c not in FORMULAIRE_INTERNE}
    if "champs" in vue:
        vue["champs"] = champs_avec_etape(vue["champs"])
    return vue


def expirer_formulaires_orphelins() -> None:
    limite = datetime.now(timezone.utc) - DELAI_FORMULAIRE_ORPHELIN

    def orphelin(e):
        return e.get("statut") in ("en_preparation", "en_envoi") and (lire_date(e.get("maj_le")) or limite) < limite

    if not any(orphelin(e) for e in stockage.lire("formulaires.json").values()):
        return

    def action(formulaires):
        for e in formulaires.values():
            if orphelin(e) and e["statut"] == "en_envoi" and e.get("prise"):
                e.update(statut="a_verifier", raison="Envoi interrompu : vérifie sur le site si ta candidature est partie.", jeton="", maj_le=maintenant())
            elif orphelin(e):
                e.update(statut="erreur", raison="Interrompu : relance la préparation.", jeton="", maj_le=maintenant())

    stockage.modifier("formulaires.json", action)


def verifier_preparable(entree: dict) -> None:
    if entree.get("statut") == "en_envoi":
        raise HTTPException(status_code=409, detail="Un envoi est en cours")
    if entree.get("statut") in ("envoye", "a_verifier"):
        raise HTTPException(status_code=409, detail="Formulaire déjà envoyé sur ce site.")
    if entree.get("statut") in ("a_preparer", "en_preparation"):
        raise HTTPException(status_code=409, detail="Une préparation est déjà en cours")


def preparer_formulaire(identifiant: str, offre: dict) -> dict:
    if deja_candidate(identifiant):
        raise HTTPException(status_code=409, detail=MESSAGE_DEJA_POSTULE)
    expirer_formulaires_orphelins()
    verifier_preparable(stockage.lire("formulaires.json").get(identifiant, {}))
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    if not lettre.get("lettre", "").strip() and lettre.get("statut") not in ("demandee", "en_cours"):
        demander_lettre(identifiant)
    hote = hote_et_chemin(offre["url"])[0]

    def action(formulaires):
        verifier_preparable(formulaires.get(identifiant, {}))
        instant = maintenant()
        precedents = champs_repondus(formulaires.get(identifiant, {}))
        formulaires[identifiant] = {
            "statut": "a_preparer", "raison": "", "url": "", "site": hote, "jeton": uuid.uuid4().hex,
            "demandee_le": instant, "maj_le": instant, "envoye_le": None,
            "champs": [], "capture": False, "capture_envoi": False,
            "champs_precedents": precedents,
        }
        return vue_formulaire(formulaires[identifiant])

    resultat = stockage.modifier("formulaires.json", action)
    effacer_captures(identifiant)
    return resultat


FORMULAIRE_PARTI = ("en_envoi", "envoye", "a_verifier")
MESSAGE_DEJA_POSTULE = "Tu as déjà postulé à cette offre"


def deja_candidate(identifiant: str) -> bool:
    candidature = stockage.lire("candidatures.json").get(identifiant, {})
    if any(not e.get("relance") for e in candidature.get("envois", [])):
        return True
    if stockage.lire("formulaires.json").get(identifiant, {}).get("statut") in FORMULAIRE_PARTI:
        return True
    offre = next((o for o in stockage.lire("offres.json") if o["id"] == identifiant), None)
    return offre is not None and offre["statut"] not in ("nouvelle", "enregistree")


def adresse_candidature(offre: dict) -> str:
    candidature = stockage.lire("candidatures.json").get(offre["id"], {})
    envois = candidature.get("envois") or []
    dernier = next((e["a"] for e in reversed(envois) if e.get("a")), "")
    adresse = ((candidature.get("brouillon") or {}).get("a") or dernier or offre.get("email") or "").strip()
    if re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", adresse):
        return adresse
    trouve = re.search(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", offre.get("description") or "")
    return trouve[0] if trouve else ""


def declencher_formulaire(offre: dict) -> None:
    if deja_candidate(offre["id"]):
        return
    site = site_carriere_de(offre["url"])
    if site is not None:
        if not site["active"]:
            return
    elif adresse_candidature(offre):
        return
    if stockage.lire("formulaires.json").get(offre["id"], {}).get("statut") not in (None, "annule", "erreur"):
        return
    try:
        preparer_formulaire(offre["id"], offre)
    except HTTPException:
        pass


def formulaire_de(identifiant: str) -> dict:
    trouver_offre(identifiant)
    expirer_formulaires_orphelins()
    return vue_formulaire(stockage.lire("formulaires.json").get(identifiant))


@app.get("/api/offres/{identifiant}/formulaire")
def lire_formulaire(identifiant: str):
    return formulaire_de(identifiant)


@app.post("/api/offres/{identifiant}/formulaire/preparer")
def demander_formulaire(identifiant: str):
    return preparer_formulaire(identifiant, trouver_offre(identifiant))


def modifier_formulaire(identifiant: str, action):
    trouver_offre(identifiant)
    expirer_formulaires_orphelins()

    def enveloppe(formulaires):
        entree = formulaires.get(identifiant)
        if entree is None:
            raise HTTPException(status_code=404, detail="Aucun formulaire pour cette offre")
        return vue_formulaire(action(entree) or entree)

    return stockage.modifier("formulaires.json", enveloppe)


def vide(valeur) -> bool:
    return valeur is None or valeur == ""


@app.put("/api/offres/{identifiant}/formulaire/champs")
def modifier_champs_formulaire(identifiant: str, entree: ChampsFormulaireEntree):
    if deja_candidate(identifiant):
        raise HTTPException(status_code=409, detail=MESSAGE_DEJA_POSTULE)

    def action(formulaire):
        if formulaire["statut"] != "a_valider":
            raise HTTPException(status_code=409, detail="Le formulaire n'est pas à valider")
        champs = {c["id"]: c for c in formulaire["champs"]}
        inconnus = [i for i in (*entree.valeurs, *entree.fichiers) if i not in champs]
        if inconnus:
            raise HTTPException(status_code=422, detail=f"Champs inconnus : {', '.join(inconnus)}")
        for i, valeur in entree.valeurs.items():
            champs[i]["valeur"] = valeur
            if not vide(valeur):
                champs[i]["a_completer"] = False
        for i, fichier in entree.fichiers.items():
            champs[i]["fichier"] = fichier
            if fichier:
                champs[i]["a_completer"] = False
        formulaire["maj_le"] = maintenant()

    return modifier_formulaire(identifiant, action)


def champ_manquant(champ: dict) -> bool:
    if champ["a_completer"]:
        return True
    if not champ["requis"]:
        return False
    if champ["type"] == "fichier":
        return not champ.get("fichier")
    return vide(champ.get("valeur")) or champ.get("valeur") is False


@app.post("/api/offres/{identifiant}/formulaire/valider")
def valider_formulaire(identifiant: str, entree: Optional[ValiderEntree] = None):
    def action(formulaire):
        if formulaire["statut"] != "a_valider":
            raise HTTPException(status_code=409, detail="Le formulaire n'est pas à valider")
        if entree is not None and entree.maj_le is not None and entree.maj_le != formulaire["maj_le"]:
            raise HTTPException(status_code=409, detail="Le formulaire a changé : relis-le avant de valider.")
        manquants = [c["label"] or c["id"] for c in formulaire["champs"] if champ_manquant(c)]
        if manquants:
            raise HTTPException(status_code=422, detail="Champs à compléter : " + ", ".join(manquants))
        formulaire.update(statut="en_envoi", jeton=uuid.uuid4().hex, maj_le=maintenant(), prise=False, commencee_le=None)

    return modifier_formulaire(identifiant, action)


@app.post("/api/offres/{identifiant}/formulaire/annuler")
def annuler_formulaire(identifiant: str):
    def action(formulaire):
        if formulaire["statut"] == "envoye":
            raise HTTPException(status_code=409, detail="Le formulaire est déjà envoyé")
        if formulaire["statut"] == "en_envoi" and formulaire.get("prise"):
            raise HTTPException(status_code=409, detail="Envoi déjà en cours : impossible d'annuler.")
        formulaire.update(statut="annule", jeton="", maj_le=maintenant())

    return modifier_formulaire(identifiant, action)


@app.get("/api/offres/{identifiant}/formulaire/capture.png")
def lire_capture_formulaire(identifiant: str, type: str = "preparation"):
    trouver_offre(identifiant)
    entree = stockage.lire("formulaires.json").get(identifiant, {})
    if type not in ("preparation", "envoi") or not entree.get("capture" if type == "preparation" else "capture_envoi"):
        raise HTTPException(status_code=404, detail="Aucune capture")
    try:
        with open(chemin_capture(identifiant, type), "rb") as f:
            contenu = f.read()
    except OSError:
        raise HTTPException(status_code=404, detail="Aucune capture")
    return Response(contenu, media_type="image/png", headers={"Cache-Control": "no-store"})


def lettre_en_attente(lettre: dict) -> bool:
    if lettre.get("statut") not in ("demandee", "en_cours"):
        return False
    depuis = lire_date(lettre.get("maj_le")) or lire_date(lettre.get("demandee_le"))
    return depuis is None or datetime.now(timezone.utc) - depuis <= DELAI_LETTRE_ATTENDUE


@app.post("/api/agent/formulaire/demande")
def prendre_demande_formulaire():
    signaler("formulaire")
    expirer_formulaires_orphelins()
    offres = {o["id"]: o for o in stockage.lire("offres.json")}
    lettres = stockage.lire("lettres.json")
    profil = stockage.lire("profil.json")
    parametres = stockage.lire("parametres.json")

    sites_compte = [s["url"] for s in parametres["sites_carrieres"] if s.get("active") and s.get("compte")]
    sites_carrieres = [s["url"] for s in parametres["sites_carrieres"] if s.get("active")]
    disparues = []

    def action(formulaires):
        envois = [(e["maj_le"] or "", i) for i, e in formulaires.items() if e["statut"] == "en_envoi" and not e.get("prise")]
        preparations = [
            (e["demandee_le"] or "", i) for i, e in formulaires.items()
            if e["statut"] == "a_preparer" and not lettre_en_attente(lettres.get(i, {}))
        ]
        for _, identifiant in sorted(envois) + sorted(preparations):
            if identifiant not in offres:
                del formulaires[identifiant]
                disparues.append(identifiant)
                continue
            entree = formulaires[identifiant]
            envoi = entree["statut"] == "en_envoi"
            instant = maintenant()
            entree.update(statut="en_envoi" if envoi else "en_preparation", maj_le=instant, commencee_le=instant, prise=True)
            offre = offres[identifiant]
            lettre = lettres.get(identifiant, {})
            return {
                "demandee": True,
                "mode": "envoyer" if envoi else "preparer",
                "offre_id": identifiant,
                "jeton": entree["jeton"],
                "offre": {c: offre.get(c, "") for c in ("titre", "entreprise", "lieu", "type", "url", "description")},
                "site": site_carriere_active(offre["url"]),
                "candidat": {"nom": profil["nom"], **parametres["infos_candidat"]},
                "lettre": lettre.get("lettre", ""),
                "cv": lettre.get("cv", ""),
                "fichiers": {"cv": f"/api/offres/{identifiant}/cv.pdf?repli=1", "lettre": f"/api/offres/{identifiant}/lettre.pdf?repli=1"},
                "url": entree["url"],
                "champs": champs_avec_etape(entree["champs"]) if envoi else [],
                "champs_precedents": [] if envoi else entree.get("champs_precedents", []),
                "sites_compte": sites_compte,
                "sites_carrieres": sites_carrieres,
            }
        return {"demandee": False}

    resultat = stockage.modifier("formulaires.json", action)
    for identifiant in disparues:
        effacer_captures(identifiant)
    return resultat


def enregistrer_envoi_formulaire(identifiant: str, site: str, instant: str) -> None:
    def action_offres(offres):
        for offre in offres:
            if offre["id"] == identifiant and offre["statut"] in ("nouvelle", "enregistree"):
                offre["statut"] = "postulee"

    def action_candidatures(donnees):
        candidature = entree_modifiable(donnees, identifiant)
        candidature["envois"].append({
            "le": instant, "a": "", "objet": f"Formulaire en ligne – {site}", "corps": "",
            "cv": "adapte", "relance": False, "canal": "formulaire", "message_id": "",
        })
        ajouter_evenement(candidature, "envoi", f"Formulaire envoyé sur {site}", instant)

    stockage.modifier("offres.json", action_offres)
    stockage.modifier("candidatures.json", action_candidatures)


@app.put("/api/agent/formulaire/{offre_id}")
def enregistrer_formulaire_agent(offre_id: str, entree: AgentFormulaireEntree):
    def controler(formulaires):
        formulaire = formulaires.get(offre_id)
        if formulaire is None or formulaire.get("jeton") != entree.jeton or formulaire["statut"] not in ("en_preparation", "en_envoi"):
            raise HTTPException(status_code=409, detail="Demande remplacée ou supprimée")
        autorises = ("a_valider", "a_finir", "erreur") if formulaire["statut"] == "en_preparation" else ("envoye", "a_verifier", "a_finir", "erreur")
        if entree.statut not in autorises:
            raise HTTPException(status_code=422, detail=f"Statut {entree.statut} refusé en {formulaire['statut']}")
        return formulaire

    def action(formulaires):
        formulaire = controler(formulaires)
        instant = maintenant()
        if formulaire["statut"] == "en_preparation":
            formulaire["champs"] = [c.model_dump() for c in entree.champs]
        if entree.url:
            formulaire["url"] = entree.url
        formulaire.update(statut=entree.statut, raison=entree.raison, maj_le=instant)
        if entree.statut == "envoye":
            formulaire["envoye_le"] = instant
            formulaire.pop("champs_precedents", None)

    if entree.statut == "envoye":
        site = stockage.modifier("formulaires.json", lambda formulaires: controler(formulaires)["site"])
        correspondance = next((o for o in stockage.lire("offres.json") if o["id"] == offre_id), None)
        carriere = site_carriere_de(correspondance["url"]) if correspondance else None
        enregistrer_envoi_formulaire(offre_id, carriere["nom"] if carriere else site, maintenant())
    stockage.modifier("formulaires.json", action)
    return {"ok": True}


@app.put("/api/agent/formulaire/{offre_id}/capture")
async def enregistrer_capture_agent(offre_id: str, request: Request, jeton: str = "", type: str = "preparation"):
    if type not in ("preparation", "envoi"):
        raise HTTPException(status_code=422, detail="type : preparation ou envoi")
    cle = "capture" if type == "preparation" else "capture_envoi"

    def controler(formulaires):
        formulaire = formulaires.get(offre_id)
        if formulaire is None or not jeton or formulaire.get("jeton") != jeton:
            raise HTTPException(status_code=409, detail="Demande remplacée ou supprimée")
        if formulaire.get(cle):
            raise HTTPException(status_code=409, detail="Capture déjà enregistrée")
        return formulaire

    controler(stockage.lire("formulaires.json"))
    if int(request.headers.get("content-length") or 0) > TAILLE_CAPTURE_MAX:
        raise HTTPException(status_code=413, detail="Image trop grosse (5 Mo maximum)")
    morceaux = []
    taille = 0
    async for morceau in request.stream():
        taille += len(morceau)
        if taille > TAILLE_CAPTURE_MAX:
            raise HTTPException(status_code=413, detail="Image trop grosse (5 Mo maximum)")
        morceaux.append(morceau)
    contenu = b"".join(morceaux)
    if not contenu.startswith(SIGNATURE_PNG):
        raise HTTPException(status_code=400, detail="L'image doit être un PNG")

    def action(formulaires):
        formulaire = controler(formulaires)
        os.makedirs(stockage.dossier_donnees(), exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=stockage.dossier_donnees(), delete=False, suffix=".tmp") as f:
            f.write(contenu)
        os.replace(f.name, chemin_capture(offre_id, type))
        formulaire["capture" if type == "preparation" else "capture_envoi"] = True

    stockage.modifier("formulaires.json", action)
    return {"ok": True}


@app.get("/api/activite")
def lire_activite():
    expirer_lettres_orphelines()
    expirer_formulaires_orphelins()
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
    formulaire = None
    for identifiant, e in stockage.lire("formulaires.json").items():
        if e.get("statut") in ("en_preparation", "en_envoi") and identifiant in offres:
            formulaire = {
                "offre_id": identifiant,
                "entreprise": offres[identifiant].get("entreprise", ""),
                "mode": "preparer" if e["statut"] == "en_preparation" else "envoyer",
                "depuis": e.get("commencee_le") or e.get("maj_le"),
            }
            break
    return {"recherche": {"etat": etat, "depuis": depuis}, "lettres": lettres, "formulaire": formulaire, "agents": dict(DERNIER_APPEL), "boite": boite.etat()}
