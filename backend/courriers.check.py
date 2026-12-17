import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException

import courriers
import main
import stockage
import taches
from modeles import AgentLettreEntree, AgentTacheEntree, ContactEntree, MessageEntree


def code(fonction, *args):
    try:
        fonction(*args)
    except HTTPException as e:
        return e.status_code
    return None


def rendre(prise, resultat):
    taches.enregistrer_tache_agent(prise["id"], AgentTacheEntree(jeton=prise["jeton"], statut="ok", resultat=resultat))


def attendre(type_, cible):
    return taches.lister_taches(type_, cible)[0]


stockage.modifier("offres.json", lambda o: o.append({**stockage.offre_defaut(), "id": "o1", "url": "https://x.fr/1", "titre": "Stage réseau", "entreprise": "Acme", "lieu": "Paris", "type": "stage", "description": "d", "notes": "note privée", "statut": "enregistree", "spontanee": True}))
stockage.modifier("profil.json", lambda p: p.update(nom="Camille Test", cv_modele="Camille Test\ncamille@example.org\n06 12 34 56 78\nlinkedin.com/in/camille\n2022 - 2024 Technicien réseau"))

assert code(courriers.demander_mail, "o1") == 400
assert code(courriers.demander_mail, "inconnue") == 404

jeton = "j1"
stockage.modifier("lettres.json", lambda l: l.update(o1={"statut": "demandee", "jeton": jeton, "lettre": "", "cv": "", "lettre_modele": "m", "cv_modele": "c", "demandee_le": "2026-12-17T10:00:00+00:00", "maj_le": main.maintenant()}))

stockage.modifier("parametres.json", lambda p: p["infos_candidat"].update(disponibilite="à partir de mars 2027", duree="4 mois"))
demande = main.prendre_demande_lettre()
assert demande["disponibilite"] == "à partir de mars 2027" and demande["duree"] == "4 mois"
assert demande["offre"]["spontanee"] is True
main.enregistrer_lettre_agent("o1", AgentLettreEntree(jeton=demande["jeton"], brut="=== LETTRE ===\nBonjour Acme, je candidate.\n=== CV ===\n# Camille Test", statut="prete"))
assert attendre("mail", "o1")["statut"] == "demandee"
assert main.lire_lettre("o1")["mail"] is None
assert code(courriers.demander_mail, "o1") == 409

prise = taches.prendre_demande_tache()
contexte = prise["contexte"]
assert contexte["offre"]["notes"] == "note privée" and contexte["offre"]["spontanee"] is True and contexte["lettre"].startswith("Bonjour Acme")
assert "{" not in contexte["modele_corps"] and "Acme" in contexte["modele_corps"] and "Camille Test" in contexte["modele_corps"]

rendre(prise, {"objet": "Candidature [Poste]", "corps": "Bonjour"})
assert attendre("mail", "o1")["statut"] == "erreur" and main.lire_lettre("o1")["mail"] is None
taches.demander("mail", "o1")
rendre(taches.prendre_demande_tache(), {"objet": "x" * 201, "corps": "Bonjour"})
assert attendre("mail", "o1")["statut"] == "erreur"
taches.demander("mail", "o1")
rendre(taches.prendre_demande_tache(), {"objet": "Candidature – Stage réseau – Camille Test", "corps": "Bonjour,\n\nCordialement"})
mail = main.lire_lettre("o1")["mail"]
assert attendre("mail", "o1")["statut"] == "ok" and mail["objet"].startswith("Candidature") and mail["le"]

main.demander_lettre("o1")
assert main.lire_lettre("o1")["mail"] is None

stockage.modifier("lettres.json", lambda l: l["o1"].update(statut="prete", lettre="Texte"))
stockage.modifier("parametres.json", lambda p: p.update(mail_claude=False))
taches.lister_taches("mail", "o1")
stockage.modifier("taches.json", lambda t: t.clear())
courriers.demander_mail_automatique("o1")
assert taches.lister_taches("mail", "o1") == []
stockage.modifier("parametres.json", lambda p: p.update(mail_claude=True))
stockage.modifier("candidatures.json", lambda d: d.update(o1={"brouillon": {"a": "x"}}))
courriers.demander_mail_automatique("o1")
assert taches.lister_taches("mail", "o1") == []
stockage.modifier("candidatures.json", lambda d: d.update(o1={"envois": [{"le": "x"}]}))
courriers.demander_mail_automatique("o1")
assert taches.lister_taches("mail", "o1") == []
stockage.modifier("candidatures.json", lambda d: d.clear())
courriers.demander_mail_automatique("o1")
assert len(taches.lister_taches("mail", "o1")) == 1
courriers.demander_mail_automatique("o1")

contact = main.ajouter_contact(ContactEntree(nom="Jean Dupont", entreprise="Acme", poste="RH", email="jean@example.org", telephone="0102030405", linkedin="https://linkedin.com/in/jean", notes="Rencontré au forum"))
assert code(courriers.demander_message, contact["id"], MessageEntree(but="recommandation")) == 400
assert code(courriers.demander_message, "inconnu", MessageEntree(but="conseil")) == 404
assert code(courriers.demander_message, contact["id"], MessageEntree(but="conseil", offre_id="inconnue")) == 404
vue = courriers.demander_message(contact["id"], MessageEntree(but="recommandation", offre_id="o1"))
assert vue["type"] == "message" and "params" not in vue

prise = taches.prendre_demande_tache()
while prise["type"] != "message":
    taches.terminer(prise["id"], "erreur", "x")
    prise = taches.prendre_demande_tache()
contexte = prise["contexte"]
brut = repr(contexte)
for secret in ("jean@example.org", "0102030405", "linkedin.com", "camille@example.org", "06 12 34 56 78"):
    assert secret not in brut, secret
assert contexte["nom"] == "Camille Test" and contexte["offre"]["titre"] == "Stage réseau" and contexte["contact"]["nom"] == "Jean Dupont"
assert "Camille Test" in contexte["cv"] and "2022 - 2024" in contexte["cv"] and contexte["but"] == "recommandation"
rendre(prise, {"objet": "Bonjour", "texte": "Bonjour Jean, ..."})
message = main.lister_contacts()[0]["message"]
assert message["but"] == "recommandation" and message["offre_id"] == "o1" and message["texte"].startswith("Bonjour Jean") and message["le"]
assert attendre("message", contact["id"])["statut"] == "ok"

courriers.demander_message(contact["id"], MessageEntree(but="relance"))
main.supprimer_contact(contact["id"])
prise = taches.prendre_demande_tache()
assert prise["demandee"] is False or prise["type"] != "message"
assert attendre("message", contact["id"])["statut"] == "erreur"

autre = main.ajouter_contact(ContactEntree(nom="Anne Martin"))
courriers.demander_message(autre["id"], MessageEntree(but="conseil"))
prise = taches.prendre_demande_tache()
main.supprimer_contact(autre["id"])
rendre(prise, {"objet": "Salut", "texte": "Bonjour Anne"})
assert attendre("message", autre["id"])["statut"] == "ok"

modele = "{Type} – {poste} chez {entreprise} ({de_type}), {nom}"
assert courriers.remplir(modele, {"titre": "Stage dev", "entreprise": "Acme", "type": "stage"}, "C") == "Stage dev chez Acme (de stage), C"
assert courriers.remplir(modele, {"titre": "Dév réseau", "entreprise": "Acme", "type": "alternance"}, "C") == "Alternance – Dév réseau chez Acme (d'alternance), C"

for brut, propre in [
    ("Stagiaire informatique et réseau (H/F)", "Stagiaire informatique et réseau"),
    ("STAGE - Technicien réseau - F/H", "Technicien réseau"),
    ("STAGE – Ingénieur QEMU – H/F", "Ingénieur QEMU"),
    ("Stage dev", "Stage dev"),
    ("Développeur H/F/X", "Développeur"),
    ("H/F", "H/F"),
    ("Chef de projet F / H", "Chef de projet"),
    ("Dév [f/h/x] sénior", "Dév sénior"),
    ("Technicien H/F - Bordeaux", "Technicien - Bordeaux"),
    ("STAGE ingénieur DevOps F/H", "Stage ingénieur DevOps"),
    ("Ingénieur DevOps, F/H", "Ingénieur DevOps"),
    ("Stages multiples", "Stages multiples"),
    ("Stage, réseau", "Stage, réseau"),
    ("Dev H/F/Z", "Dev H/F/Z"),
    ("ALTERNANCE développeur", "Alternance développeur"),
    ("Admin SH/Forge [f/h]", "Admin SH/Forge"),
    ("SH/Forge", "SH/Forge"),
    ("Admin TCP/IP", "Admin TCP/IP"),
]:
    assert courriers.titre_propre(brut) == propre, brut
assert courriers.remplir(modele, {"titre": "Stagiaire informatique et réseau (H/F)", "entreprise": "Acme", "type": "stage"}, "C") == "Stagiaire informatique et réseau chez Acme (de stage), C"
assert courriers.remplir(modele, {"titre": "Alternante support (F/H)", "entreprise": "Acme", "type": "alternance"}, "C") == "Alternante support chez Acme (d'alternance), C"
assert courriers.remplir(modele, {"titre": "STAGE - Technicien réseau - F/H", "entreprise": "Acme", "type": "stage"}, "C") == "Stage – Technicien réseau chez Acme (de stage), C"

print("courriers.check.py ok")
