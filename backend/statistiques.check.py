import os
import sys
import tempfile
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

import statistiques
import stockage

PARAMETRES = {"objectif_semaine": 5, "debut_vise": ""}


def offre(identifiant, statut="postulee", source="Site A", spontanee=False):
    return {"id": identifiant, "statut": statut, "source": source, "spontanee": spontanee}


def envoi(le, canal=None, relance=False):
    return {"le": le, "a": "", "objet": "", "corps": "", "cv": "adapte", "relance": relance, "message_id": "", **({"canal": canal} if canal else {})}


def reponse(le, automatique=False):
    return {"le": le, "de": "x", "objet": "", "extrait": "", "automatique": automatique, "vue": False, "message_id": "m"}


def evenement(le, type_, texte=""):
    return {"le": le, "type": type_, "texte": texte}


def fait(offres, donnees, instant, parametres=PARAMETRES):
    return statistiques.calculer(offres, donnees, parametres, instant)


vide = fait([], {}, datetime(2026, 12, 17, 10, tzinfo=timezone.utc))
assert vide["total_envoyees"] == 0 and vide["taux_reponse"] is None and vide["delai_reponse_jours"] is None
assert vide["par_canal"] == [] and vide["par_source"] == [] and vide["debut_vise"] is None and vide["jours_restants"] is None
assert len(vide["semaines"]) == 8 and vide["semaines"][-1]["debut"] == "2026-12-14" and vide["semaines"][0]["debut"] == "2026-10-26"

instant = datetime(2026, 12, 17, 10, tzinfo=timezone.utc)
offres = [
    offre("a", source="Site A"),
    offre("b", statut="reponse", source="Site A"),
    offre("c", statut="entretien", source="Site B", spontanee=True),
    offre("d", statut="postulee", source="Site B"),
    offre("e", statut="refusee", source="Site C"),
    offre("f", statut="enregistree"),
    offre("g", statut="postulee", source="Site A"),
]
donnees = {
    "a": {"envois": [envoi("2026-12-14T09:00:00+00:00"), envoi("2026-12-21T09:00:00+00:00", relance=True)], "reponses": [reponse("2026-12-15T09:00:00+00:00"), reponse("2026-12-14T10:00:00+00:00", True)]},
    "b": {"envois": [envoi("2026-12-10T09:00:00+00:00", "formulaire")], "reponses": [reponse("2026-12-11T09:00:00+00:00")]},
    "c": {"envois": [envoi("2026-12-01T09:00:00+00:00", "formulaire")], "evenements": [evenement("2026-12-05T09:00:00+00:00", "statut", "entretien")], "entretiens": [{"le": "2026-12-20T10:00:00+00:00", "duree_min": 30}]},
    "d": {"envois": [envoi("2026-12-06T23:30:00+00:00")], "relance_le": "2026-12-10T00:00:00+00:00"},
    "e": {"envois": [envoi("2026-11-02T09:00:00+00:00")], "reponses": [reponse("2026-11-04T09:00:00+00:00")]},
    "f": {"brouillon": {"a": "x"}},
    "g": {"brouillon": {"a": "x"}, "envois": [envoi("2026-12-15T09:00:00+00:00", "formulaire")], "reponses": [reponse("2026-12-15T10:00:00+00:00", True)]},
}
donnees = {k: {"brouillon": None, "envois": [], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": [], **v} for k, v in donnees.items()}
s = fait(offres, donnees, instant, {"objectif_semaine": 3, "debut_vise": "2026-12-10"})
assert s["total_envoyees"] == 6 and s["total_reponses"] == 4
assert s["taux_reponse"] == 66.7
assert s["total_entretiens"] == 1
assert s["envoyees_semaine"] == 2 and s["objectif_semaine"] == 3
assert [x["envoyees"] for x in s["semaines"]] == [0, 1, 0, 0, 0, 1, 2, 2]
assert s["delai_reponse_jours"] == 1.5
assert s["par_canal"] == [{"cle": "mail", "envoyees": 3, "reponses": 2}, {"cle": "formulaire", "envoyees": 3, "reponses": 2}]
assert s["par_origine"] == [{"cle": "offre", "envoyees": 5, "reponses": 3}, {"cle": "spontanee", "envoyees": 1, "reponses": 1}]
assert s["par_source"][0] == {"source": "Site A", "envoyees": 3, "reponses": 2}
assert s["jours_restants"] == 0 and s["debut_vise"] == "2026-12-10"
assert s["brouillons"] == 1 and s["a_relancer"] == 1

futur = fait(offres, donnees, instant, {"objectif_semaine": 3, "debut_vise": "2027-01-01"})
assert futur["jours_restants"] == 15
assert fait(offres, donnees, instant, {"objectif_semaine": 3, "debut_vise": "n'importe quoi"})["debut_vise"] is None

sources = [offre(f"s{i}", source=f"S{i}") for i in range(10)]
beaucoup = fait(sources, {o["id"]: {"brouillon": None, "envois": [envoi("2026-12-14T09:00:00+00:00")], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": []} for o in sources}, instant)
assert len(beaucoup["par_source"]) == 8 and beaucoup["taux_reponse"] == 0.0

dimanche_soir_utc = "2027-03-28T22:30:00+00:00"
ete = fait([offre("x")], {"x": {"brouillon": None, "envois": [envoi(dimanche_soir_utc)], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": []}}, datetime(2027, 3, 29, 8, tzinfo=timezone.utc))
assert ete["semaines"][-1] == {"debut": "2027-03-29", "envoyees": 1} and ete["semaines"][-2]["envoyees"] == 0
assert [x["debut"] for x in ete["semaines"]][-3:] == ["2027-03-15", "2027-03-22", "2027-03-29"]

avant = fait([offre("x")], {"x": {"brouillon": None, "envois": [envoi("2027-03-28T21:30:00+00:00")], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": []}}, datetime(2027, 3, 29, 8, tzinfo=timezone.utc))
assert avant["semaines"][-1]["envoyees"] == 0 and avant["semaines"][-2]["envoyees"] == 1

automne = fait([offre("x")], {"x": {"brouillon": None, "envois": [envoi("2026-10-25T22:30:00+00:00")], "reponses": [], "evenements": [], "relance_le": None, "entretiens": [], "demarches": []}}, datetime(2026, 10, 26, 12, tzinfo=timezone.utc))
assert automne["semaines"][-1] == {"debut": "2026-10-26", "envoyees": 0} and automne["semaines"][-2]["envoyees"] == 1

print("ok")
