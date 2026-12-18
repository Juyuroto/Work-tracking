import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from pydantic import ValidationError

import main
import stockage
from modeles import ParametresEntree

NOUVELLES = ("civilite", "date_naissance", "nationalite", "preavis", "niveau_etudes", "ecole", "formation", "fin_etudes", "langues", "experience", "handicap")


def entree(**infos):
    return ParametresEntree(infos_candidat=infos)


def refuse(**infos):
    try:
        entree(**infos)
    except ValidationError:
        return True
    return False


with open(os.path.join(os.environ["DATA_DIR"], "parametres.json"), "w", encoding="utf-8") as f:
    json.dump({"infos_candidat": {"email": "a@exemple.fr", "pays": "France"}}, f)
assert all(stockage.parametres_defaut()["infos_candidat"][c] == "" for c in NOUVELLES)

valides = dict(
    civilite="Madame", date_naissance="2003-05-17", nationalite="Française", preavis="Aucun (étudiant)", niveau_etudes="Bac+3",
    ecole="École X", formation="Licence", fin_etudes="Juin 2027", langues="Français (natif)", experience="Moins d'un an",
    handicap="Je préfère ne pas répondre",
)
resultat = main.modifier_parametres(entree(**valides))["infos_candidat"]
assert all(resultat[c] == v for c, v in valides.items()) and resultat["email"] == "a@exemple.fr"
resultat = main.modifier_parametres(entree(civilite="", date_naissance=""))["infos_candidat"]
assert resultat["civilite"] == "" and resultat["date_naissance"] == "" and resultat["ecole"] == "École X"

assert refuse(civilite="Monsieur Madame") and refuse(civilite="monsieur")
assert refuse(date_naissance="2003-13-01") and refuse(date_naissance="17/05/2003") and refuse(date_naissance="1899-12-31")
assert refuse(date_naissance="2999-01-01")
assert refuse(niveau_etudes="Bac+9") and refuse(handicap="Peut-être") and refuse(ecole="a\nb")

with open(os.path.join(os.environ["DATA_DIR"], "parametres.json"), "w", encoding="utf-8") as f:
    json.dump({"infos_candidat": {"email": "a@exemple.fr"}}, f)
candidat = {**stockage.parametres_defaut()["infos_candidat"], **stockage.lire("parametres.json")["infos_candidat"]}
assert all(candidat[c] == "" for c in NOUVELLES) and candidat["email"] == "a@exemple.fr"
print("parametres.check.py OK")
