import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException

import entreprises
import main
import stockage
import taches
from modeles import AnalyserEntreprisesEntree, ChercherEntreprisesEntree, EntrepriseModif, EntreprisesResultat

GRAND_GROUPE = {
    "siren": "394026934", "nom_complet": "EXPERIS FRANCE (EXPERIS)", "nom_raison_sociale": "EXPERIS FRANCE",
    "activite_principale": "62.01Z", "nature_juridique": "5710", "tranche_effectif_salarie": "51",
    "siege": {
        "activite_principale": "62.03Z", "adresse": "15 RUE CHRISTIAN PAUC 44300 NANTES", "code_postal": "44300",
        "libelle_commune": "NANTES", "nom_commercial": "EXPERIS", "tranche_effectif_salarie": "32",
    },
    "matching_etablissements": [{
        "activite_principale": "62.02A", "adresse": "MAMA WORKS BORDEAUX BAT G4 51 QUAI LAWTON 33300 BORDEAUX",
        "code_postal": "33300", "libelle_commune": "BORDEAUX", "nom_commercial": None, "liste_enseignes": ["EXPERIS BORDEAUX"],
        "tranche_effectif_salarie": "22",
    }],
}
INDEPENDANT = {
    "siren": "111222333", "nom_complet": "DUPONT JEAN", "nature_juridique": "1000", "tranche_effectif_salarie": "NN",
    "activite_principale": "62.01Z",
    "siege": {"adresse": "1 RUE X 33000 BORDEAUX", "code_postal": "33000", "libelle_commune": "BORDEAUX"},
    "matching_etablissements": [],
}
PETITE = {
    "siren": "444555666", "nom_complet": "ATELIER LOGICIEL", "nature_juridique": "5499", "tranche_effectif_salarie": "03",
    "activite_principale": "62.01Z",
    "siege": {"adresse": "2 PLACE Y 33000 BORDEAUX", "code_postal": "33000", "libelle_commune": "BORDEAUX", "activite_principale": "62.01Z"},
    "matching_etablissements": [],
}

e = entreprises.en_entreprise(GRAND_GROUPE, "Informatique et numérique", False)
assert (e["nom"], e["ville"], e["code_postal"]) == ("Experis Bordeaux", "Bordeaux", "33300")
assert e["adresse"] == "Mama Works Bordeaux Bat G4 51 Quai Lawton"
assert e["activite"] == "Conseil en systèmes et logiciels informatiques" and e["effectif"] == "2 000 à 4 999 salariés"
assert entreprises.en_entreprise({**GRAND_GROUPE, "matching_etablissements": [{**GRAND_GROUPE["matching_etablissements"][0], "liste_enseignes": None}]}, "Juridique", False)["nom"] == "Experis France"
assert entreprises.en_entreprise(INDEPENDANT, "Juridique", False) is None
assert entreprises.en_entreprise(INDEPENDANT, "Juridique", True)["nom"] == "Dupont Jean"

assert len(entreprises.SECTEURS) == 19

appels = []
PAGES = {1: [GRAND_GROUPE, INDEPENDANT, PETITE], 2: []}


def faux_appel(parametres):
    appels.append(parametres)
    return {"results": PAGES.get(parametres["page"], []), "total_results": 160, "page": parametres["page"]}


entreprises.appeler = faux_appel
recherche = ChercherEntreprisesEntree(secteur="Informatique et numérique", lieu="33", tailles=["1-9", "250+"])
assert entreprises.chercher_entreprises(recherche) == {"ajoutees": 3, "total": 160}
assert appels[0]["departement"] == "33" and "code_postal" not in appels[0]
assert appels[0]["tranche_effectif_salarie"] == "01,02,03,32,41,42,51,52,53" and len(appels) == 1
assert entreprises.chercher_entreprises(recherche)["ajoutees"] == 0
appels.clear()
assert entreprises.chercher_entreprises(ChercherEntreprisesEntree(secteur="Juridique", lieu="33000"))["ajoutees"] == 0
assert appels[0]["code_postal"] == "33000" and "tranche_effectif_salarie" not in appels[0]

try:
    entreprises.chercher_entreprises(ChercherEntreprisesEntree(secteur="Inconnu", lieu="33"))
    raise SystemExit("secteur inconnu accepté")
except HTTPException as erreur:
    assert erreur.status_code == 422

liste = entreprises.lister_entreprises()
assert len(liste) == 3
ids = [x["id"] for x in liste]
assert entreprises.modifier_entreprise(ids[0], EntrepriseModif(site="https://exemple.fr", email="rh@exemple.fr"))["site"] == "https://exemple.fr"

vue = entreprises.analyser_entreprises(AnalyserEntreprisesEntree(ids=[ids[0], ids[0], "absent"]))
assert vue["type"] == "entreprises" and "params" not in vue
tache = stockage.lire("taches.json")[0]
contexte = entreprises.contexte(tache)
assert [x["id"] for x in contexte["entreprises"]] == [ids[0]] and set(contexte) == {"recherche", "cv", "entreprises"}
resultat = EntreprisesResultat.model_validate({"entreprises": [
    {"id": ids[0], "site": "https://exemple.fr", "email": "pas un mail", "pertinence": 4, "pourquoi": "Edite des logiciels."},
    {"id": ids[1], "site": "", "email": "", "pertinence": 9, "pourquoi": "x"},
]})
assert len(resultat.entreprises) == 1
assert entreprises.appliquer(tache, resultat) == {"analysees": 1}
assert entreprises.lister_entreprises()[0]["id"] == ids[0] and entreprises.lister_entreprises()[0]["pertinence"] == 4

assert entreprises.email_du_site("rh@exemple.fr", "https://www.exemple.fr/x") == "rh@exemple.fr"
assert entreprises.email_du_site("rh@mail.exemple.fr", "https://exemple.fr") == "rh@mail.exemple.fr"
assert entreprises.email_du_site("rh@exemple.fr", "https://carrieres.exemple.fr") == "rh@exemple.fr"
assert entreprises.email_du_site("rh@autre.fr", "https://exemple.fr") == ""
assert entreprises.email_du_site("rh@exemple.fr", "") == ""
nouvelle = EntreprisesResultat.model_validate({"entreprises": [
    {"id": ids[1], "site": "https://autre.fr", "email": "rh@pirate.fr", "pertinence": 3},
    {"id": ids[2], "site": "https://tiers.fr", "email": "rh@tiers.fr", "pertinence": 3},
]})
stockage.modifier("entreprises.json", lambda l: [e.update(site="https://main.fr", email="") for e in l if e["id"] == ids[1]])
entreprises.appliquer(tache, nouvelle)
par_id = {e["id"]: e for e in stockage.lire("entreprises.json")}
assert par_id[ids[1]]["site"] == "https://main.fr" and par_id[ids[1]]["email"] == ""
assert par_id[ids[2]]["site"] == "https://tiers.fr" and par_id[ids[2]]["email"] == "rh@tiers.fr"
assert par_id[ids[0]]["email"] == "rh@exemple.fr"

stockage.modifier("recherche.json", lambda r: r.update(domaine="DevOps, Cloud", type="les_deux"))
offre_id = entreprises.retenir_entreprise(ids[0])["offre_id"]
offre = stockage.lire("offres.json")[0]
assert offre["id"] == offre_id and offre["spontanee"] and offre["statut"] == "enregistree" and offre["type"] == "stage"
assert offre["titre"] == "Stage DevOps" and offre["email"] == "rh@exemple.fr" and offre["source"] == "Candidature spontanée"
assert "Edite des logiciels." in offre["description"] and "Bordeaux" in offre["description"]
assert [x for x in stockage.lire("entreprises.json") if x["id"] == ids[0]][0]["statut"] == "retenue"
try:
    entreprises.retenir_entreprise(ids[0])
    raise SystemExit("double retenue")
except HTTPException as erreur:
    assert erreur.status_code == 409

main.supprimer_offre(offre_id)
retablie = [x for x in stockage.lire("entreprises.json") if x["id"] == ids[0]][0]
assert retablie["statut"] == "proposee" and retablie["offre_id"] is None

stockage.modifier("entreprises.json", lambda l: l.extend(
    {**l[0], "id": f"e{i}", "siren": f"9{i:08d}", "statut": "ecartee" if i < 600 else "proposee", "trouvee_le": f"2026-01-01T00:{i // 60:02d}:{i % 60:02d}+00:00"} for i in range(520)
))
stockage.modifier("entreprises.json", entreprises.elaguer)
reste = stockage.lire("entreprises.json")
assert len(reste) == 500 and not any(x["id"] == "e0" for x in reste) and any(x["id"] == ids[0] for x in reste)

from commun import sans_coordonnees

cv = "\n".join([
    "Éloïse Martin-Durand",
    "Email : eloise.martin@exemple.fr",
    "Tél : 06 12 34 56 78 | +33 (0)7 98 76 54 32 | 01.23.45.67.89 | 04-56-78-90-12",
    "linkedin.com/in/eloise-martin | github.com/eloise-m | https://exemple.fr/portfolio",
    "12 bis rue des Lilas",
    "33000 Bordeaux",
    "Paris 75011",
    "14/03/2003",
    "Née le 14 mars 2003 à Lyon",
    "Stage - Admin systèmes - 2025 - 2028",
    "03 février au 21 février - 2025",
    "Certifiée CCNA, Windows Server 2019, Python 3.12.1, Docker 24.0.7",
    "Contact : Martin eloise",
])
resultat_cv = sans_coordonnees(cv, "Éloïse Martin-Durand")
assert resultat_cv.splitlines() == [
    "Stage - Admin systèmes - 2025 - 2028",
    "03 février au 21 février - 2025",
    "Certifiée CCNA, Windows Server 2019, Python 3.12.1, Docker 24.0.7",
], resultat_cv
assert sans_coordonnees("Je suis Eloise MARTIN, dev. Martinez code.", "Éloïse Martin") == "Je suis , dev. Martinez code."
assert sans_coordonnees("Dev web | eloise@exemple.fr | Bordeaux") == "Dev web | Bordeaux"
assert sans_coordonnees("", "x") == "" and sans_coordonnees("Python") == "Python"

stockage.modifier("profil.json", lambda p: p.update(nom="Éloïse Martin", cv_modele="Eloise Martin\nelo@exemple.fr\nAdmin réseau CCNA"))
assert entreprises.contexte({"params": {"ids": [ids[1]]}})["cv"] == "Admin réseau CCNA"
print("entreprises.check.py OK")
