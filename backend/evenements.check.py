import os
import sys
import tempfile
from datetime import timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

import evenements
import stockage
from modeles import EvenementModif, EvenementsResultat

jour = evenements.aujourdhui()


def trouve(url, debut, fin=None, titre="Forum"):
    return {"titre": titre, "type": "forum", "debut": debut.isoformat(), "fin": fin.isoformat() if fin else None,
            "lieu": "Bordeaux", "en_ligne": False, "url": url, "description": "Pour les étudiants."}


def lot(*liste):
    return EvenementsResultat.model_validate({"evenements": list(liste)})


stockage.modifier("evenements.json", lambda d: d.clear())
assert evenements.lister_evenements() == {"le": None, "evenements": []}

demain, hier = jour + timedelta(days=1), jour - timedelta(days=1)
resultat = lot(
    trouve("https://exemple.fr/b", demain + timedelta(days=5)),
    trouve("https://exemple.fr/a", demain),
    trouve("https://exemple.fr/passe", hier),
    trouve("https://exemple.fr/en-cours", hier, jour),
    trouve("ftp://exemple.fr/mauvais", demain),
)
assert len(resultat.evenements) == 4
assert evenements.appliquer({}, resultat) == {"ajoutes": 3, "trouves": 3}
vue = evenements.lister_evenements()
assert vue["le"] and [e["url"] for e in vue["evenements"]] == ["https://exemple.fr/en-cours", "https://exemple.fr/a", "https://exemple.fr/b"]
assert all(e["masque"] is False and e["id"] for e in vue["evenements"])

a = vue["evenements"][1]
assert evenements.modifier_evenement(a["id"], EvenementModif(masque=True))["masque"] is True
assert [e["url"] for e in evenements.lister_evenements()["evenements"]] == ["https://exemple.fr/en-cours", "https://exemple.fr/b"]

assert evenements.appliquer({}, lot(trouve("https://exemple.fr/a/", demain, titre="Forum bis"))) == {"ajoutes": 0, "trouves": 1}
tout = stockage.lire("evenements.json")["evenements"]
assert len(tout) == 3 and [e for e in tout if e["id"] == a["id"]][0]["masque"] is True
assert [e for e in tout if e["id"] == a["id"]][0]["titre"] == "Forum bis"
assert all(e["url"] != "https://exemple.fr/passe" for e in tout)

stockage.modifier("evenements.json", lambda d: d.update(evenements=[{**tout[0], "debut": hier.isoformat(), "fin": None}]))
assert evenements.lister_evenements()["evenements"] == []
print("evenements.check.py OK")
