import statistics
from datetime import date, datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter

import stockage
from commun import est_a_relancer, lire_candidature, lire_date, reponse_humaine

router = APIRouter()

PARIS = ZoneInfo("Europe/Paris")
STATUTS_REPONSE = ("reponse", "entretien", "acceptee", "refusee")
TYPES_REPONSE = ("reponse", "entretien")
STATUTS_FINIS = ("entretien", "acceptee", "refusee", "ecartee")
SEMAINES = 8
SOURCES_MAX = 8


def lundi(instant: datetime) -> date:
    jour = instant.astimezone(PARIS).date()
    return jour - timedelta(days=jour.weekday())


def premier_envoi(candidature: dict) -> Optional[dict]:
    envois = [e for e in candidature["envois"] if not e.get("relance") and lire_date(e.get("le"))]
    return min(envois, key=lambda e: lire_date(e["le"]), default=None)


def date_reponse(offre: dict, candidature: dict) -> Optional[datetime]:
    humaines = [lire_date(r["le"]) for r in candidature["reponses"] if not r["automatique"] and lire_date(r["le"])]
    deduites = [
        lire_date(e["le"]) for e in candidature["evenements"]
        if lire_date(e["le"]) and (e["type"] in TYPES_REPONSE or (e["type"] == "statut" and e["texte"] in STATUTS_REPONSE))
    ]
    dates = humaines or deduites
    return min(dates, default=None)


def a_repondu(offre: dict, candidature: dict) -> bool:
    return reponse_humaine(candidature) or offre["statut"] in STATUTS_REPONSE or bool(candidature["entretiens"])


def taux(reponses: int, envoyees: int) -> Optional[float]:
    return round(100 * reponses / envoyees, 1) if envoyees else None


def calculer(offres: list, donnees: dict, parametres: dict, instant: datetime) -> dict:
    debut_semaine = lundi(instant)
    semaines = {debut_semaine - timedelta(weeks=i): 0 for i in range(SEMAINES - 1, -1, -1)}
    candidatures, delais, entretiens, brouillons, relances = [], [], 0, 0, 0
    for offre in offres:
        candidature = lire_candidature(donnees, offre["id"])
        if candidature["entretiens"] or offre["statut"] == "entretien":
            entretiens += 1
        if candidature["brouillon"] and not candidature["envois"]:
            brouillons += 1
        if offre["statut"] not in STATUTS_FINIS and est_a_relancer(candidature):
            relances += 1
        premier = premier_envoi(candidature)
        if premier is None:
            continue
        envoi = lire_date(premier["le"])
        repondu = a_repondu(offre, candidature)
        reponse = date_reponse(offre, candidature) if repondu else None
        if reponse:
            delais.append(max(0, (reponse - envoi).total_seconds() / 86400))
        if lundi(envoi) in semaines:
            semaines[lundi(envoi)] += 1
        candidatures.append((offre, repondu, premier.get("canal") or "mail"))

    def groupes(cle) -> dict:
        resultat: dict = {}
        for offre, repondu, canal in candidatures:
            groupe = resultat.setdefault(cle(offre, canal), [0, 0])
            groupe[0] += 1
            groupe[1] += repondu
        return resultat

    par_source = sorted(groupes(lambda o, c: o.get("source") or "Autre").items(), key=lambda g: (-g[1][0], -g[1][1], g[0]))
    par_canal = groupes(lambda o, canal: canal)
    par_origine = groupes(lambda o, canal: "spontanee" if o.get("spontanee") else "offre")
    reponses = sum(1 for _, repondu, _ in candidatures if repondu)
    debut_vise = None
    jours_restants = None
    try:
        debut_vise = date.fromisoformat(parametres["debut_vise"])
        jours_restants = max(0, (debut_vise - instant.astimezone(PARIS).date()).days)
    except ValueError:
        debut_vise = None
    return {
        "objectif_semaine": parametres["objectif_semaine"],
        "envoyees_semaine": semaines[debut_semaine],
        "semaines": [{"debut": d.isoformat(), "envoyees": n} for d, n in semaines.items()],
        "total_envoyees": len(candidatures),
        "total_reponses": reponses,
        "taux_reponse": taux(reponses, len(candidatures)),
        "total_entretiens": entretiens,
        "delai_reponse_jours": round(statistics.median(delais), 1) if delais else None,
        "par_canal": [{"cle": c, "envoyees": par_canal[c][0], "reponses": par_canal[c][1]} for c in ("mail", "formulaire") if c in par_canal],
        "par_origine": [{"cle": c, "envoyees": par_origine[c][0], "reponses": par_origine[c][1]} for c in ("offre", "spontanee") if c in par_origine],
        "par_source": [{"source": s, "envoyees": g[0], "reponses": g[1]} for s, g in par_source[:SOURCES_MAX]],
        "debut_vise": debut_vise.isoformat() if debut_vise else None,
        "jours_restants": jours_restants,
        "a_relancer": relances,
        "brouillons": brouillons,
    }


@router.get("/api/statistiques")
def lire_statistiques():
    return calculer(
        stockage.lire("offres.json"), stockage.lire("candidatures.json"), stockage.lire("parametres.json"),
        datetime.now(timezone.utc),
    )
