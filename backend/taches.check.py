import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException
from pydantic import BaseModel

import main
import stockage
import taches
from modeles import AgentTacheEntree, NoteResultat


class Eco(BaseModel):
    texte: str


appliques = []


def contexte(tache):
    if tache["cible"] == "plante":
        raise KeyError("boum")
    if tache["cible"] == "refus":
        raise HTTPException(status_code=422, detail="Contexte impossible")
    return {"cible": tache["cible"]}


def appliquer(tache, resultat):
    appliques.append(resultat)
    return {"texte": resultat.texte}


taches.declarer("eco", contexte, Eco, appliquer)


def attendre(type_="eco", cible="a"):
    return next(t for t in taches.lister_taches(type_, cible))


def rendre(identifiant, jeton, statut="ok", resultat=None, erreur=""):
    return taches.enregistrer_tache_agent(identifiant, AgentTacheEntree(jeton=jeton, statut=statut, resultat=resultat, erreur=erreur))


def conflit(fonction, *args):
    try:
        fonction(*args)
    except HTTPException as e:
        return e.status_code
    return None


assert taches.prendre_demande_tache() == {"demandee": False}
assert main.DERNIER_APPEL["taches"] is not None

vue = taches.demander("eco", "a", {"secret": 1})
assert vue["statut"] == "demandee" and "jeton" not in vue and "params" not in vue
assert conflit(taches.demander, "eco", "a") == 409

prise = taches.prendre_demande_tache()
assert prise["demandee"] and prise["type"] == "eco" and prise["contexte"] == {"cible": "a"} and prise["modele_ia"] == "sonnet"
assert taches.tache_toujours_active(prise["id"], prise["jeton"]) == {"active": True}
assert taches.tache_toujours_active(prise["id"], "faux") == {"active": False}
assert taches.prendre_demande_tache() == {"demandee": False}

assert conflit(rendre, prise["id"], "faux", "ok", {"texte": "x"}) == 409
assert rendre(prise["id"], prise["jeton"], "ok", {"texte": {}}) == {"ok": True}
assert attendre()["statut"] == "erreur" and attendre()["erreur"] == "Réponse de Claude illisible"
assert conflit(rendre, prise["id"], prise["jeton"], "ok", {"texte": "x"}) == 409

taches.demander("eco", "a")
prise = taches.prendre_demande_tache()
assert rendre(prise["id"], prise["jeton"], "ok", {"texte": "salut"}) == {"ok": True}
assert attendre()["statut"] == "ok" and attendre()["resultat"] == {"texte": "salut"} and len(appliques) == 1

taches.demander("eco", "a")
prise = taches.prendre_demande_tache()
assert attendre()["statut"] == "en_cours"
assert taches.annuler_tache(attendre()["id"])["erreur"] == "Annulée depuis l'app"
assert conflit(taches.annuler_tache, attendre()["id"]) == 409
assert conflit(rendre, prise["id"], prise["jeton"], "ok", {"texte": "x"}) == 409
assert taches.tache_toujours_active(prise["id"], prise["jeton"]) == {"active": False}

taches.demander("eco", "refus")
assert taches.prendre_demande_tache() == {"demandee": False}
assert attendre("eco", "refus")["erreur"] == "Contexte impossible"

taches.demander("eco", "a")
prise = taches.prendre_demande_tache()
ancienne = (datetime.now(timezone.utc) - timedelta(minutes=16)).isoformat()
stockage.modifier("taches.json", lambda liste: [t.update(maj_le=ancienne) for t in liste if t["id"] == prise["id"]])
assert attendre()["statut"] == "erreur" and attendre()["erreur"] == "Interrompue : relance-la."
assert taches.actives() == []

taches.demander("eco", "a")
assert len(taches.lister_taches("eco", "a")) == 1

appeles = []
taches.automatiques.append(lambda: appeles.append(taches.demander("eco", "auto")))
taches.annuler_tache(attendre()["id"])
assert taches.prendre_demande_tache()["contexte"] == {"cible": "auto"}
assert len(appeles) == 1

for i in range(250):
    taches.demander("eco", f"x{i}")
    taches.annuler_tache(attendre("eco", f"x{i}")["id"])
assert len([t for t in stockage.lire("taches.json") if t["statut"] not in taches.ACTIVES]) <= taches.FINIES_MAX

taches.demander("eco", "plante")
taches.demander("eco", "apres")
assert taches.prendre()["contexte"] == {"cible": "apres"}
assert attendre("eco", "plante")["erreur"] == "Préparation impossible"

main.DERNIER_APPEL["taches"] = None
taches.tache_toujours_active("inconnue", "x")
assert main.DERNIER_APPEL["taches"] is not None

taches.LONGUES = ("eco_long",)
taches.declarer("eco_long", contexte, Eco, appliquer)
taches.demander("eco_long", "l")
taches.demander("eco", "courte")
assert taches.prendre_demande_tache()["type"] == "eco"
assert taches.prendre_demande_tache()["type"] == "eco_long"

resultat = NoteResultat.model_validate({"notes": [
    {"offre_id": "a", "note": 4, "pourquoi": "x" * 5000, "points_forts": ["ok", 3], "blocages": []},
    {"offre_id": "b", "note": 9},
    "n'importe quoi",
]})
assert [n.offre_id for n in resultat.notes] == ["a"] and len(resultat.notes[0].pourquoi) == 1000 and resultat.notes[0].points_forts == ["ok"]

print("taches.check.py ok")
