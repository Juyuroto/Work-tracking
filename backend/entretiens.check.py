import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException

import entretiens
import main
import stockage
import taches
from modeles import EntretienEntree, EntretienResultat


def ajouter_offre(statut="postulee", **champs):
    offre = {**stockage.offre_defaut(), "id": champs.pop("id", "o1"), "titre": "Stage réseau", "entreprise": "Acme, Inc; Co", "lieu": "Paris",
             "type": "stage", "statut": statut, "url": "https://exemple.test/o", "description": "d", "notes": "", "trouvee_le": "2026-12-01T00:00:00+00:00", **champs}
    stockage.modifier("offres.json", lambda offres: offres.append(offre))
    return offre


def entree(**champs):
    return EntretienEntree(**{"le": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(), "duree_min": 45, **champs})


assert entretiens.echapper("a\\b;c,d\r\ne\nf") == "a\\\\b\\;c\\,d\\ne\\nf"

ligne = "DESCRIPTION:" + "é" * 100 + "😀" * 20 + "x" * 80
pliee = entretiens.plier(ligne)
morceaux = pliee.split("\r\n")
assert len(morceaux) > 3
assert all(len(m.encode()) <= 75 for m in morceaux)
assert all(m.startswith(" ") for m in morceaux[1:])
assert "".join([morceaux[0]] + [m[1:] for m in morceaux[1:]]) == ligne
assert entretiens.plier("court") == "court"

offre = {"titre": "Stage réseau", "entreprise": "Acme, Inc; Co"}
fixe = datetime(2027, 3, 28, 12, 0, tzinfo=timezone.utc)
base = {"id": "e1", "le": "2027-03-29T10:00:00+02:00", "duree_min": 90, "type": "visio", "lien": "https://visio.test/x", "lieu": "", "interlocuteur": "Mme Durand", "notes": "ligne 1\nligne 2; fin"}
ics = entretiens.construire_ics(offre, base, fixe).decode()
assert ics.endswith("\r\n") and "\n" not in ics.replace("\r\n", "")
lignes = ics.split("\r\n")[:-1]
assert lignes[0] == "BEGIN:VCALENDAR" and lignes[-1] == "END:VCALENDAR"
assert "VERSION:2.0" in lignes and "DTSTAMP:20270328T120000Z" in lignes
assert "UID:e1@work-tracking" in lignes
assert "DTSTART:20270329T080000Z" in lignes and "DTEND:20270329T093000Z" in lignes
assert "SUMMARY:Entretien – Acme\\, Inc\\; Co" in lignes
assert "LOCATION:https://visio.test/x" in lignes
depliees = ics.replace("\r\n ", "")
assert "DESCRIPTION:Poste : Stage réseau\\nInterlocuteur : Mme Durand\\nLien : https://visio.test/x\\nNotes : ligne 1\\nligne 2\\; fin" in depliees
assert depliees.count("BEGIN:VALARM") == 2 and "TRIGGER:-P1D" in depliees and "TRIGGER:-PT1H" in depliees
assert entretiens.construire_ics(offre, base, fixe) == entretiens.construire_ics(offre, base, fixe)
sur_place = entretiens.construire_ics(offre, {**base, "lieu": "1 rue X, Paris", "lien": ""}, fixe).decode()
assert "LOCATION:1 rue X\\, Paris" in sur_place

ajouter_offre("enregistree")
creation = entretiens.ajouter_entretien("o1", entree(notes="n"))
assert main.trouver_offre("o1")["statut"] == "entretien"
c = main.candidature_de("o1")
assert c["etape"] == "entretien" and c["entretiens"][0]["id"] == creation["id"] and c["entretiens"][0]["fiche"] is None
assert c["evenements"][-1]["type"] == "entretien"

for statut in ("acceptee", "refusee"):
    ajouter_offre(statut, id=statut)
    entretiens.ajouter_entretien(statut, entree())
    assert main.trouver_offre(statut)["statut"] == statut

stockage.modifier("candidatures.json", lambda d: d["o1"].update(
    envois=[{"le": "2026-12-01T00:00:00+00:00", "a": "x@y.test", "objet": "", "corps": "", "cv": "adapte", "relance": False, "message_id": ""}],
    relance_le="2026-12-05T00:00:00+00:00"))
assert not main.est_a_relancer(main.lire_candidature(stockage.lire("candidatures.json"), "o1"))
ajouter_offre("postulee", id="o2")
stockage.modifier("candidatures.json", lambda d: d.update(o2={"envois": [{"le": "2026-12-01T00:00:00+00:00", "a": "x@y.test", "objet": "", "corps": "", "cv": "adapte", "relance": False, "message_id": ""}], "relance_le": "2026-12-05T00:00:00+00:00"}))
assert main.candidature_de("o2")["a_relancer"]
entretiens.ajouter_entretien("o2", entree(le=(datetime.now(timezone.utc) - timedelta(days=2)).isoformat()))
assert main.candidature_de("o2")["relance_le"] is None and not main.candidature_de("o2")["a_relancer"]

liste = entretiens.lister_entretiens()
assert [e["offre"]["id"] for e in liste].count("o1") == 1 and all("fiche" not in e for e in liste)
assert "o2" not in [e["offre"]["id"] for e in liste]
assert [e["le"] for e in liste] == sorted(e["le"] for e in liste)
encours = entretiens.ajouter_entretien("o1", entree(le=(datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat(), duree_min=30))
assert encours["id"] in [e["id"] for e in entretiens.lister_entretiens()]
passe = entretiens.ajouter_entretien("o1", entree(le=(datetime.now(timezone.utc) - timedelta(minutes=40)).isoformat(), duree_min=30))
assert passe["id"] not in [e["id"] for e in entretiens.lister_entretiens()]

candidatures = main.lister_candidatures()
ids = {x["offre"]["id"] for x in candidatures}
assert {"o1", "o2", "acceptee", "refusee"} <= ids
o1 = next(x for x in candidatures if x["offre"]["id"] == "o1")
assert o1["prochain_entretien"]["id"] == encours["id"] and set(o1["prochain_entretien"]) == {"id", "le", "type"}
assert o1["offre"]["spontanee"] is False and o1["demarches"] == [] and not o1["a_relancer"]
assert next(x for x in candidatures if x["offre"]["id"] == "o2")["prochain_entretien"] is None

main.enregistrer_demarches("o1", main.DemarchesEntree(faites=["cv", "lettre", "cv"]))
assert main.candidature_de("o1")["demarches"] == ["cv", "lettre"]

tache = entretiens.demander_fiche("o1", creation["id"])
assert tache["type"] == "entretien" and tache["cible"] == creation["id"]
try:
    entretiens.demander_fiche("o1", "inconnu")
    raise AssertionError
except HTTPException as e:
    assert e.status_code == 404

stockage.modifier("profil.json", lambda p: p.update(nom="Jean Test", cv_modele="CV\nMail jean@test.fr\nTel 06 12 34 56 78\n12 rue des Lilas\nRéseaux"))
stockage.modifier("parametres.json", lambda p: p["infos_candidat"].update(adresse="12 rue des Lilas", competences="Linux, Node.js jeantest.dev", projets="Homelab"))
brut = stockage.lire("taches.json")[0]
contexte = entretiens.contexte_entretien(brut)
assert contexte["offre"]["entreprise"] == "Acme, Inc; Co" and contexte["entretien"]["duree_min"] == 45
assert "jean@test.fr" not in contexte["cv"] and "06 12" not in contexte["cv"] and "Lilas" not in contexte["cv"] and "Réseaux" in contexte["cv"]
assert "nom" not in contexte and "Jean Test" not in contexte["cv"]
assert contexte["competences"] == "Linux, Node.js" and "notes" in contexte["entretien"] and "interlocuteur" not in contexte["entretien"]

resultat = EntretienResultat.model_validate({"entreprise": "E", "questions": [{"question": "Q", "piste": "P"}], "projets": [], "a_demander": ["x"], "vigilance": []})
assert entretiens.appliquer_fiche(brut, resultat) == {"entretien_id": creation["id"]}
fiche = next(e for e in main.candidature_de("o1")["entretiens"] if e["id"] == creation["id"])["fiche"]
assert fiche["entreprise"] == "E" and fiche["le"]

entretiens.modifier_entretien("o1", creation["id"], entree(duree_min=60, notes="autre"))
modifie = next(e for e in main.candidature_de("o1")["entretiens"] if e["id"] == creation["id"])
assert modifie["duree_min"] == 60 and modifie["notes"] == "autre" and modifie["fiche"] == fiche

reponse = entretiens.lire_agenda("o1", creation["id"])
assert reponse.media_type.startswith("text/calendar") and reponse.headers["content-disposition"].startswith("attachment;")
assert b"BEGIN:VCALENDAR" in reponse.body

entretiens.supprimer_entretien("o1", creation["id"])
try:
    entretiens.appliquer_fiche(brut, resultat)
    raise AssertionError
except HTTPException as e:
    assert e.status_code == 404
try:
    entretiens.contexte_entretien(brut)
    raise AssertionError
except HTTPException as e:
    assert e.status_code == 404
for restant in list(main.candidature_de("o1")["entretiens"]):
    entretiens.supprimer_entretien("o1", restant["id"])
assert main.trouver_offre("o1")["statut"] == "entretien"

print("ok")
