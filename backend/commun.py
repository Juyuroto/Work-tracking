import re
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException

import stockage
from modeles import normaliser_url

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


def sans_accents(texte: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", (texte or "").lower()) if unicodedata.category(c) != "Mn")


EMAIL_TEXTE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
LIEN_TEXTE = re.compile(r"(?:https?://|www\.)\S+|\b(?:[\w-]+\.)?(?:linkedin|github|gitlab)\.com(?:/\S*)?", re.I)
TELEPHONE = re.compile(r"(?<![\w+])(?:(?:\+|00)33\s?(?:\(0\)\s?)?|0)[1-9](?:[\s.\-]?\d{2}){4}(?!\d)")
NAISSANCE = re.compile(r"\bn[ée]e?(?:\(e\))?\s+le\s+\d.*$", re.I)
DATE_SEULE = re.compile(r"\s*\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}\s*")
RUE = re.compile(
    r"\b\d{1,4}\s*(?:bis|ter)?,?\s+(?:rue|avenue|av\.|boulevard|bd|all[ée]e|place|chemin|impasse|route|quai|cours|square|passage|r[ée]sidence|voie)\s+\w",
    re.I,
)
CODE_POSTAL = re.compile(r"(?:.*[,\s])?(?<!\d)\d{5}\s+[A-ZÀ-ÖØ-Ý][^\d]*|[^\d]*[^\W\d_]\W*(?<!\d)\d{5}")
ETIQUETTES = re.compile(r"contact|t[ée]l[ée]phone|t[ée]l|e-?mail|mail|mobile|phone|linkedin|github|gitlab|portfolio|site|adresse|n[ée]e?(?:\(e\))?", re.I)
SEPARATEURS = re.compile(r"(?:\s*[|•·]\s*){2,}")


def motif_nom(nom: str) -> Optional[re.Pattern]:
    mots = re.findall(r"[^\W\d_]+", sans_accents(nom))
    formes = {r"\s+".join(mots), *(m for m in mots if len(m) >= 3)} if mots else set()
    formes.discard("")
    if not formes or all(len(f) < 3 for f in formes):
        return None
    return re.compile(r"(?<![^\W\d_])(?:" + "|".join(sorted(formes, key=len, reverse=True)) + r")(?![^\W\d_])")


def retirer_nom(ligne: str, motif: Optional[re.Pattern]) -> str:
    ligne = unicodedata.normalize("NFC", ligne)
    plie = sans_accents(ligne)
    if motif is None or len(plie) != len(ligne):
        return ligne
    morceaux, fin = [], 0
    for m in motif.finditer(plie):
        morceaux.append(ligne[fin:m.start()])
        fin = m.end()
    return "".join(morceaux) + ligne[fin:]


DOMAINE_NU = re.compile(r"(?<![\w@-])[\w-]+(?:\.[\w-]+)*\.[^\W\d_]{2,}(?![\w-])(?:/\S*)?")


def retirer_domaines(ligne: str, nom: str) -> str:
    mots = [m for m in re.findall(r"[^\W\d_]+", sans_accents(nom)) if len(m) >= 3]
    if not mots:
        return ligne
    return DOMAINE_NU.sub(lambda m: "" if any(mot in sans_accents(m.group(0)) for mot in mots) else m.group(0), ligne)


def sans_coordonnees(texte: str, nom: str = "") -> str:
    motif = motif_nom(nom)
    lignes = []
    for ligne in (texte or "").splitlines():
        if DATE_SEULE.fullmatch(ligne) or RUE.search(ligne) or CODE_POSTAL.fullmatch(ligne.strip()):
            continue
        propre = retirer_nom(NAISSANCE.sub("", TELEPHONE.sub("", retirer_domaines(LIEN_TEXTE.sub("", EMAIL_TEXTE.sub("", ligne)), nom))), motif)
        if propre != ligne:
            propre = SEPARATEURS.sub(" | ", propre).strip(" \t|•·,;:-")
            if not re.sub(ETIQUETTES, "", propre).strip(" \t|•·,;:-()/"):
                continue
        lignes.append(propre)
    return "\n".join(lignes)


def mots_simples(texte: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", sans_accents(texte)))


def cle_doublon(titre: str) -> str:
    t = re.sub(r"\b[hf]\s*/\s*[hf]\b", " ", sans_accents(titre))
    mots = [m for m in re.findall(r"[a-z0-9]+", t) if m not in ("stage", "stagiaire", "alternance", "alternant", "alternante")]
    cle = " ".join(mots)
    return cle if len(re.sub(r"[^a-z]", "", cle)) >= 4 else ""


def cle_lieu(lieu: str) -> str:
    t = re.sub(r"\([^)]*\)", " ", sans_accents(lieu))
    return " ".join(m for m in re.findall(r"[a-z]+", t) if m not in ("france", "cedex"))


def meme_lieu(a: str, b: str) -> bool:
    a, b = cle_lieu(a), cle_lieu(b)
    return not a or not b or a == b


def urls_offre(offre: dict) -> list:
    return [offre["url"]] + [lien["url"] for lien in offre.get("autres_liens") or []]


def url_connue(offres: list, url: str) -> bool:
    cle = normaliser_url(url)
    return any(normaliser_url(u) == cle for o in offres for u in urls_offre(o))


def trouver_doublon(offres: list, candidate: dict) -> Optional[dict]:
    cle = cle_doublon(candidate["titre"])
    if not cle:
        return None
    entreprise = mots_simples(candidate["entreprise"])
    for offre in offres:
        if (
            offre["type"] == candidate["type"]
            and mots_simples(offre["entreprise"]) == entreprise
            and cle_doublon(offre["titre"]) == cle
            and meme_lieu(offre.get("lieu", ""), candidate.get("lieu", ""))
        ):
            return offre
    return None


def ajouter_lien(offre: dict, url: str, source: str) -> None:
    offre.setdefault("autres_liens", []).append({"url": url, "source": source})


def fin_entretien(entretien: dict) -> Optional[datetime]:
    debut = lire_date(entretien["le"])
    return debut + timedelta(minutes=entretien["duree_min"]) if debut else None


def prochain_entretien(candidature: dict, instant: Optional[datetime] = None) -> Optional[dict]:
    instant = instant or datetime.now(timezone.utc)
    a_venir = [e for e in candidature["entretiens"] if (fin_entretien(e) or instant) > instant]
    return min(a_venir, key=lambda e: lire_date(e["le"]), default=None)


def reponse_humaine(candidature: dict) -> bool:
    return any(not r["automatique"] for r in candidature["reponses"])


def est_a_relancer(candidature: dict) -> bool:
    echeance = lire_date(candidature["relance_le"])
    return (
        any(e.get("canal") != "formulaire" for e in candidature["envois"])
        and echeance is not None and echeance <= datetime.now(timezone.utc)
        and not reponse_humaine(candidature) and prochain_entretien(candidature) is None
    )
