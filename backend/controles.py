import io
import os
import re
import unicodedata
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException
from pypdf import PdfReader

import documents
import stockage
import taches
from commun import maintenant, trouver_offre
from modeles import ControleEntree, ControleResultat

router = APIRouter()

REPERE = re.compile(r"\[([^\[\]\n]{1,60})\]|\{([^{}\n]{1,60})\}")
MOT_REPETE = re.compile(r"\b([^\W\d_]{2,})\s+\1\b", re.IGNORECASE)
REPETITIONS_PERMISES = ("nous", "vous")
FORMES_JURIDIQUES = ("sas", "sasu", "sa", "sarl", "eurl", "group", "groupe", "france", "inc", "ltd", "gmbh")
LIGNES_MODELE = ("ENTREPRISE", "ADRESSEENTREPRISE")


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


def pdf_cv_offre_ou_400(identifiant: str) -> tuple[bytes, str]:
    try:
        return pdf_cv_offre(identifiant)
    except HTTPException:
        raise HTTPException(status_code=400, detail="Aucun CV adapté à envoyer")


def pdf_cv_choisi(identifiant: str, choix: str) -> tuple[bytes, str]:
    if choix == "adapte":
        return pdf_cv_offre_ou_400(identifiant)
    try:
        with open(chemin_cv(), "rb") as f:
            contenu = f.read()
    except FileNotFoundError:
        raise HTTPException(status_code=400, detail="Aucun CV d'origine enregistré")
    return contenu, stockage.lire("profil.json")["cv_nom"] or "CV.pdf"


def lire_pdf(contenu: bytes) -> Optional[PdfReader]:
    try:
        return PdfReader(io.BytesIO(contenu))
    except Exception:
        return None


def texte_du_pdf(contenu: bytes) -> str:
    lecteur = lire_pdf(contenu)
    if lecteur is None:
        return ""
    try:
        return documents.normaliser_espacement("\n".join(p.extract_text() or "" for p in lecteur.pages)).strip()
    except Exception:
        return ""


def police_incluse(police) -> bool:
    police = police.get_object()
    if police.get("/Subtype") == "/Type3":
        return True
    if police.get("/Subtype") == "/Type0":
        descendants = police.get("/DescendantFonts")
        police = descendants[0].get_object() if descendants else police
    descripteur = police.get("/FontDescriptor")
    if descripteur is None:
        return False
    descripteur = descripteur.get_object()
    return any(cle in descripteur for cle in ("/FontFile", "/FontFile2", "/FontFile3"))


def polices_non_incluses(contenu: bytes) -> bool:
    lecteur = lire_pdf(contenu)
    if lecteur is None:
        return False
    try:
        for page in lecteur.pages:
            ressources = page.get("/Resources")
            polices = ressources.get_object().get("/Font") if ressources is not None else None
            if polices is not None and not all(police_incluse(p) for p in polices.get_object().values()):
                return True
    except Exception:
        return False
    return False


def genere_par_l_app(contenu: bytes) -> bool:
    lecteur = lire_pdf(contenu)
    try:
        return lecteur is not None and not (lecteur.metadata.producer or lecteur.metadata.creator)
    except Exception:
        return False


def probleme(gravite: str, ou: str, texte: str, extrait: str = "", correction: str = "") -> dict:
    return {"gravite": gravite, "ou": ou, "extrait": extrait[:100], "probleme": texte, "correction": correction}


def reperes_restants(texte: str, gravite: str, ou: str) -> list[dict]:
    trouves = []
    for m in REPERE.finditer(texte):
        if re.search(r"[^\W\d_]|\.\.\.|…", m.group(1) or m.group(2)) and m.group(0) not in [t["extrait"] for t in trouves]:
            trouves.append(probleme(gravite, ou, f"Repère non rempli : {m.group(0)}", m.group(0), "Remplace-le par le vrai texte."))
    return trouves


def compact(texte: str) -> str:
    sans = unicodedata.normalize("NFD", texte)
    return re.sub(r"[\W_]+", "", "".join(c for c in sans if not unicodedata.combining(c))).lower()


def noyau_entreprise(nom: str) -> str:
    sans = unicodedata.normalize("NFD", nom.replace(".", ""))
    mots = re.findall(r"[^\W_]+", "".join(c for c in sans if not unicodedata.combining(c)).lower())
    return "".join(m for m in mots if m not in FORMES_JURIDIQUES)


def lignes_modele(texte: str) -> list[str]:
    trouvees = []
    for ligne in texte.split("\n"):
        brut = re.sub(r"\s+", "", ligne)
        if brut in LIGNES_MODELE and brut == brut.upper():
            trouvees.append(ligne.strip())
    return trouvees


def controle_lettre(offre: dict, texte: str, nombre_pages: int) -> list[dict]:
    if not texte:
        return [probleme("bloquant", "lettre", "La lettre est vide.")]
    trouves = reperes_restants(texte, "bloquant", "lettre")
    for ligne in lignes_modele(texte):
        trouves.append(probleme("bloquant", "lettre", f"Repère de modèle resté dans la lettre : {ligne}", ligne, "Remplace-le par le vrai texte."))
    noyau = noyau_entreprise(offre.get("entreprise", ""))
    if noyau and noyau not in compact(texte):
        trouves.append(probleme("attention", "lettre", f"Le nom de l'entreprise ({offre['entreprise']}) n'apparaît pas dans la lettre."))
    for m in MOT_REPETE.finditer(texte):
        if m.group(1).lower() not in REPETITIONS_PERMISES:
            trouves.append(probleme("attention", "lettre", f"Mot répété : « {m.group(0)} »", m.group(0), "Supprime le doublon."))
    if nombre_pages > 1:
        trouves.append(probleme("attention", "lettre", f"La lettre fait {nombre_pages} pages.", "", "Raccourcis-la pour tenir sur une page."))
    return trouves


def controle_police(contenu: bytes, ou: str) -> list[dict]:
    if not polices_non_incluses(contenu):
        return []
    gravite = "bloquant" if genere_par_l_app(contenu) else "attention"
    return [probleme(gravite, ou, "Une police n'est pas incluse dans le PDF : il peut s'afficher mal chez le recruteur.")]


def controle_mail(objet: str, corps: str) -> list[dict]:
    return reperes_restants(objet, "bloquant", "mail") + reperes_restants(corps, "bloquant", "mail")


def analyser(offre: dict, objet: str, corps: str, pdf_lettre: Optional[bytes] = None, pdf_cv: Optional[bytes] = None) -> tuple[list[dict], str, str]:
    trouves = controle_mail(objet, corps)
    texte_lettre = texte_cv = ""
    if pdf_lettre is not None:
        texte_lettre = texte_du_pdf(pdf_lettre)
        lecteur = lire_pdf(pdf_lettre)
        trouves += controle_lettre(offre, texte_lettre, len(lecteur.pages) if lecteur else 1)
        trouves += controle_police(pdf_lettre, "lettre")
    if pdf_cv is not None:
        texte_cv = texte_du_pdf(pdf_cv)
        trouves += reperes_restants(texte_cv, "attention", "cv")
        trouves += controle_police(pdf_cv, "cv")
    return trouves, texte_lettre, texte_cv


def refuser(trouves: list[dict]) -> None:
    premier = next((p for p in trouves if p["gravite"] == "bloquant"), None)
    if premier:
        raise HTTPException(status_code=409, detail=f"Contrôle : {premier['probleme']}")


def controler_envoi(offre: dict, entree, pdf_lettre: bytes, pdf_cv: bytes) -> None:
    if entree.forcer:
        return
    trouves, _, _ = analyser(offre, entree.objet, entree.corps, pdf_lettre, pdf_cv)
    refuser(trouves)


def controler_formulaire(identifiant: str) -> None:
    formulaire = stockage.lire("formulaires.json").get(identifiant, {})
    joints = {c.get("fichier") for c in formulaire.get("champs", []) if c.get("type") == "fichier"}
    if formulaire.get("statut") != "a_valider" or not joints & {"cv", "lettre"}:
        return
    offre = trouver_offre(identifiant)
    pdfs = {}
    for nom, fonction in (("lettre", pdf_lettre_offre), ("cv", pdf_cv_offre)):
        if nom in joints:
            try:
                pdfs[nom] = fonction(identifiant)[0]
            except HTTPException as e:
                if e.status_code != 404:
                    raise
    trouves, _, _ = analyser(offre, "", "", pdfs.get("lettre"), pdfs.get("cv"))
    refuser(trouves)


def vue_controle(identifiant: str) -> dict:
    tache = taches.derniere("controle", identifiant)
    entree = stockage.lire("controles.json").get(identifiant) or {}
    return {
        "statut": tache["statut"] if tache else "aucun",
        "erreur": tache["erreur"] if tache else "",
        "le": entree.get("le"),
        "pour": entree.get("pour"),
        "automatiques": entree.get("automatiques", []),
        "problemes": entree.get("problemes", []),
    }


@router.get("/api/offres/{identifiant}/controle")
def lire_controle(identifiant: str):
    trouver_offre(identifiant)
    return vue_controle(identifiant)


@router.post("/api/offres/{identifiant}/controle", status_code=202)
def demander_controle(identifiant: str, entree: ControleEntree):
    offre = trouver_offre(identifiant)
    lettre = stockage.lire("lettres.json").get(identifiant, {})
    if lettre.get("statut") != "prete" or not lettre.get("lettre", "").strip():
        raise HTTPException(status_code=400, detail="La lettre n'est pas prête")
    precedente = taches.derniere("controle", identifiant)
    if precedente and precedente["statut"] in taches.ACTIVES:
        raise HTTPException(status_code=409, detail="Claude s'en occupe déjà")
    pdf_lettre = pdf_lettre_offre(identifiant)[0]
    pdf_cv = pdf_cv_choisi(identifiant, entree.cv)[0]
    trouves, texte_lettre, texte_cv = analyser(offre, entree.objet, entree.corps, pdf_lettre, pdf_cv)
    pour = {"a": entree.a, "objet": entree.objet, "corps": entree.corps, "cv": entree.cv, "lettre_maj_le": lettre.get("maj_le")}
    taches.demander("controle", identifiant, {"lettre": texte_lettre, "cv": texte_cv, "mail": {"a": entree.a, "objet": entree.objet, "corps": entree.corps}})

    def action(controles):
        controles[identifiant] = {"le": None, "pour": pour, "automatiques": trouves, "problemes": []}

    stockage.modifier("controles.json", action)
    return vue_controle(identifiant)


def contexte(tache: dict) -> dict:
    offre = trouver_offre(tache["cible"])
    return {
        "offre": {c: offre.get(c, "") for c in ("titre", "entreprise", "lieu", "type", "spontanee", "description")},
        "nom": stockage.lire("profil.json")["nom"],
        "date": documents.date_en_francais(datetime.now().date()),
        "lettre": tache["params"]["lettre"],
        "cv": tache["params"]["cv"],
        "mail": tache["params"]["mail"],
    }


def appliquer(tache: dict, resultat: ControleResultat) -> dict:
    sources = {
        "lettre": compact(tache["params"]["lettre"]),
        "cv": compact(tache["params"]["cv"]),
        "mail": compact(tache["params"]["mail"]["objet"] + tache["params"]["mail"]["corps"]),
    }
    problemes = []
    for p in resultat.problemes:
        gravite = p.gravite
        if gravite == "bloquant" and (not compact(p.extrait) or compact(p.extrait) not in sources[p.ou]):
            gravite = "attention"
        problemes.append({**p.model_dump(), "gravite": gravite})
    problemes.sort(key=lambda p: p["gravite"] != "bloquant")

    def action(controles):
        entree = controles.setdefault(tache["cible"], {"pour": None, "automatiques": []})
        entree.update(le=maintenant(), problemes=problemes)

    stockage.modifier("controles.json", action)
    return {"problemes": len(problemes)}


taches.declarer("controle", contexte, ControleResultat, appliquer)
