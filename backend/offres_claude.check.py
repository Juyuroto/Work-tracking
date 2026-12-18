import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException

import main
import offres_claude
import stockage
import taches
from commun import cle_doublon, meme_lieu
from modeles import AgentTacheEntree, DepuisLienEntree, OffreAgent, PasseEntree, hote_public, normaliser_url


def code(fonction, *args):
    try:
        fonction(*args)
    except HTTPException as e:
        return e.status_code
    return None


def offre(url, titre="Développeur H/F", entreprise="Acme", lieu="Bordeaux", type_="stage", source="A"):
    return {"url": url, "titre": titre, "entreprise": entreprise, "lieu": lieu, "type": type_, "source": source}


def passe(*offres):
    return main.enregistrer_passe(PasseEntree(statut="ok", offres=list(offres)))


def offres():
    return stockage.lire("offres.json")


assert cle_doublon("Stage Développeur Web (H/F) - Alternance") == cle_doublon("DEVELOPPEUR web f/h")
assert cle_doublon("Stage") == "" and cle_doublon("Dev H/F") == ""
assert meme_lieu("Bordeaux", "Bordeaux (33)") and meme_lieu("33000 Bordeaux", "bordeaux") and meme_lieu("", "Paris")
assert not meme_lieu("Bordeaux", "Paris")

assert passe(offre("https://a.fr/1"))["ajoutees"] == 1
reponse = passe(offre("https://b.fr/2/", "Développeur (H/F)", "ACME", "Bordeaux (33)", source="B"), offre("https://a.fr/1/"))
assert reponse == {"ajoutees": 0, "ignorees": 1, "regroupees": 1}, reponse
assert len(offres()) == 1 and offres()[0]["autres_liens"] == [{"url": "https://b.fr/2/", "source": "B"}]
assert passe(offre("https://b.fr/2"))["ignorees"] == 1
reponse = passe(offre("https://c.fr/3", type_="alternance"), offre("https://c.fr/4", lieu="Paris"), offre("https://c.fr/5", titre="Stage H/F"), offre("https://c.fr/6", titre="Stage"))
assert reponse == {"ajoutees": 4, "ignorees": 0, "regroupees": 0}, reponse
reponse = passe(offre("https://d.fr/7", titre="Chef de projet", lieu=""), offre("https://d.fr/8", titre="Chef de projet H/F", lieu="Lyon"))
assert reponse["ajoutees"] == 1 and reponse["regroupees"] == 1

principale = next(o for o in offres() if o["url"] == "https://a.fr/1")
main.modifier_offre(principale["id"], main.OffreModif(statut="refusee"))
assert passe(offre("https://e.fr/9"))["regroupees"] == 1
assert code(main.ajouter_offre, main.OffreManuelle(url="https://e.fr/9/", titre="X", entreprise="Y", type="stage")) == 409
assert main.ajouter_offre(main.OffreManuelle(url="https://f.fr/10", titre="X", entreprise="Y", type="stage", spontanee=True))["spontanee"] is True
assert main.ajouter_offre(main.OffreManuelle(url="https://f.fr/11", titre="X", entreprise="Y", type="stage"))["spontanee"] is False

stockage.modifier("offres.json", lambda liste: liste.clear())
passe(offre("https://a.fr/1", titre="Dev A"), offre("https://a.fr/2", titre="Dev B"), offre("https://a.fr/3", titre="Dev C"))
ids = [o["id"] for o in offres()]
spontanee = {**stockage.offre_defaut(), "id": "sp", "url": "https://s.fr", "titre": "Spontanee", "entreprise": "S", "lieu": "", "type": "stage", "statut": "enregistree", "trouvee_le": "2020-01-01T00:00:00+00:00", "spontanee": True}
stockage.modifier("offres.json", lambda liste: liste.append(spontanee))

assert [o["id"] for o in offres_claude.a_noter()].count("sp") == 0
offres_claude.demander_notes()
assert taches.lister_taches("note") == []
stockage.modifier("profil.json", lambda p: p.update(cv_modele="CV texte, adresse a la rue X"))
stockage.modifier("parametres.json", lambda p: p["infos_candidat"].update(competences="Python", niveau_etudes="Bac+4", telephone="0600000000", adresse="rue X"))
offres_claude.demander_notes()
assert len(taches.lister_taches("note")) == 1
assert taches.lister_taches("note")[0]["statut"] == "demandee"
stockage.modifier("offres.json", lambda liste: liste.remove(next(o for o in liste if o["id"] == ids[2])))
reponse = taches.prendre_demande_tache()
assert reponse["type"] == "note"
contexte = reponse["contexte"]
assert {o["id"] for o in contexte["offres"]} == set(ids[:2]) and contexte["cv"] and contexte["competences"] == "Python"
assert contexte["infos"]["niveau_etudes"] == "Bac+4" and "formation" in contexte["infos"] and "fin_etudes" in contexte["infos"]
assert "0600000000" not in str(contexte) and "rue X" not in str(contexte["offres"])
resultat = {"notes": [
    {"offre_id": ids[0], "note": 4, "pourquoi": "Colle", "points_forts": ["Python"], "blocages": []},
    {"offre_id": "inconnue", "note": 5, "pourquoi": "", "points_forts": [], "blocages": []},
]}
taches.enregistrer_tache_agent(reponse["id"], AgentTacheEntree(jeton=reponse["jeton"], statut="ok", resultat=resultat))
a, b = (next(o for o in offres() if o["id"] == i) for i in ids[:2])
assert a["note"] == 4 and a["note_le"] and a["note_points_forts"] == ["Python"]
assert b["note"] is None and b["note_le"]
assert next(o for o in offres() if o["id"] == "sp")["note_le"] is None
assert offres_claude.a_noter() == []
offres_claude.demander_notes()
assert taches.lister_taches("note")[0]["statut"] == "ok"

assert code(offres_claude.renoter) is None
assert taches.lister_taches("note")[0]["statut"] == "demandee"
assert offres_claude.renoter() == {"a_noter": 2}
assert offres_claude.a_noter()
reponse = taches.prendre_demande_tache()
taches.enregistrer_tache_agent(reponse["id"], AgentTacheEntree(jeton=reponse["jeton"], statut="erreur", erreur="panne"))
assert taches.echec_recent("note")
offres_claude.demander_notes()
assert taches.lister_taches("note")[0]["statut"] == "erreur"
stockage.modifier("taches.json", lambda t: t.clear())

ancien = (datetime.now(timezone.utc) - timedelta(days=5)).isoformat()
stockage.modifier("offres.json", lambda liste: [o.update(trouvee_le=ancien, note_le=ancien) for o in liste])
assert len(offres_claude.a_verifier()) == 2
offres_claude.demander_verifications()
assert len(taches.lister_taches("verification")) == 1
reponse = taches.prendre_demande_tache()
assert reponse["type"] == "verification" and len(reponse["contexte"]["offres"]) == 2
resultat = {"offres": [{"offre_id": ids[0], "etat": "expiree", "raison": "Pourvue"}]}
taches.enregistrer_tache_agent(reponse["id"], AgentTacheEntree(jeton=reponse["jeton"], statut="ok", resultat=resultat))
a, b = (next(o for o in offres() if o["id"] == i) for i in ids[:2])
assert a["expiree"] and a["expiree_raison"] == "Pourvue" and a["verifiee_le"]
assert not b["expiree"] and b["verifiee_le"]
assert offres_claude.a_verifier() == []
stockage.modifier("offres.json", lambda liste: [o.update(verifiee_le=ancien) for o in liste])
offres_claude.demander_verifications()
assert taches.lister_taches("verification")[0]["statut"] == "ok"
stockage.modifier("taches.json", lambda t: t[0].update(demandee_le=ancien))
offres_claude.demander_verifications()
assert taches.lister_taches("verification")[0]["statut"] == "demandee"
reponse = taches.prendre_demande_tache()
resultat = {"offres": [{"offre_id": ids[0], "etat": "ouverte", "raison": ""}, {"offre_id": ids[1], "etat": "inconnue", "raison": ""}]}
taches.enregistrer_tache_agent(reponse["id"], AgentTacheEntree(jeton=reponse["jeton"], statut="ok", resultat=resultat))
assert not next(o for o in offres() if o["id"] == ids[0])["expiree"]

for mauvaise in ("http://127.0.0.1/x", "http://localhost/x", "https://intranet/x", "https://[::1]/x", "ftp://a.fr/x", "http://127.1/x", "http://0x7f.1/x", "http://10.0.0.1/x", "http://169.254.1.1/x", "https://a.fr./x", "https://nas.lan/x", "https://box.home.arpa/x", "https://a.local/x", "https://a.internal/x", "https://x.home/x", "https://a.fr/" + "x" * 2000):
    try:
        DepuisLienEntree(url=mauvaise)
    except ValueError:
        continue
    raise AssertionError(mauvaise)
assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://a.fr/1/")) == 409
assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://a.fr/nouvelle")) is None
assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://a.fr/nouvelle")) == 409


def rendre_annonce(**champs):
    reponse = taches.prendre_demande_tache()
    assert reponse["type"] == "annonce"
    base = {"trouvee": True, "raison": "", "titre": "Stage Réseau", "entreprise": "Zeta", "lieu": "Nantes", "type": "stage", "teletravail": "", "description": "d", "publiee_le": None, "email": ""}
    taches.enregistrer_tache_agent(reponse["id"], AgentTacheEntree(jeton=reponse["jeton"], statut="ok", resultat={**base, **champs}))
    return next(t for t in taches.lister_taches("annonce") if t["id"] == reponse["id"])


total = len(offres())
tache = rendre_annonce()
cree = next(o for o in offres() if o["id"] == tache["resultat"]["offre_id"])
assert tache["statut"] == "ok" and cree["source"] == "Ajout par lien" and cree["statut"] == "enregistree" and cree["note_le"] is None
assert len(offres()) == total + 1
assert stockage.lire("formulaires.json") == {}

assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://b.fr/autre")) is None
tache = rendre_annonce(titre="stage réseau (h/f)", entreprise="ZETA", lieu="Nantes (44)")
assert tache["statut"] == "ok" and tache["resultat"]["offre_id"] == cree["id"] and len(offres()) == total + 1
assert next(o for o in offres() if o["id"] == cree["id"])["autres_liens"] == [{"url": "https://b.fr/autre", "source": "Ajout par lien"}]
assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://b.fr/autre/")) == 409

offres_claude.ajouter_depuis_lien(DepuisLienEntree(url="https://f.fr/vide"))
tache = rendre_annonce(titre="")
assert tache["statut"] == "erreur" and tache["erreur"] == offres_claude.MESSAGE_INEXPLOITABLE
offres_claude.ajouter_depuis_lien(DepuisLienEntree(url="https://f.fr/vide"))
tache = rendre_annonce(type="")
assert tache["statut"] == "erreur" and tache["erreur"] == offres_claude.MESSAGE_INEXPLOITABLE
offres_claude.ajouter_depuis_lien(DepuisLienEntree(url="https://f.fr/vide"))
tache = rendre_annonce(trouvee=False, raison="Connexion demandée")
assert tache["erreur"] == "Connexion demandée"
assert normaliser_url("https://A.fr/o1/?utm_source=z&id=5&gclid=x&jk=7&UTM_x=1&fbclid=1&_gl=2&mc_cid=3&mc_eid=4&msclkid=5") == "https://a.fr/o1?id=5&jk=7"
assert normaliser_url("https://a.fr/o?jk=7&id=5") == "https://a.fr/o?jk=7&id=5" and normaliser_url("https://a.fr/o?utm_source=z") == "https://a.fr/o"
assert normaliser_url("https://a.fr/o?id=1") != normaliser_url("https://a.fr/o?id=2")
assert code(offres_claude.ajouter_depuis_lien, DepuisLienEntree(url="https://a.fr/1?utm_source=z")) == 409
tache = offres_claude.ajouter_depuis_lien(DepuisLienEntree(url="https://z.fr/neuf?utm_medium=m&id=3"))
assert tache["cible"] == "https://z.fr/neuf?utm_medium=m&id=3"
stockage.modifier("taches.json", lambda t: t.clear())
for bon in ("https://exemple.fr/x", "https://bücher.de/x", "https://xn--bcher-kva.de/x", "https://a.b.example.com:8080/x"):
    assert hote_public(bon), bon
for mauvais in ("https://8.8.8.8/x", "https://[2001:db8::1]/x", "https://a..fr/x", "http://localhost/x"):
    assert not hote_public(mauvais), mauvais
try:
    OffreAgent.model_validate({"url": "http://192.168.1.2/o", "titre": "t", "entreprise": "e", "type": "stage"})
    raise AssertionError
except ValueError:
    pass
assert OffreAgent.model_validate({"url": "https://exemple.fr/o", "titre": "t", "entreprise": "e", "type": "stage"})

stockage.modifier("offres.json", lambda liste: liste.append({**stockage.offre_defaut(), "id": "prive", "url": "http://192.168.1.2/o", "titre": "t", "entreprise": "e", "lieu": "", "type": "stage", "statut": "nouvelle", "trouvee_le": ancien, "verifiee_le": None}))
assert "prive" not in [o["id"] for o in offres_claude.a_verifier()]
stockage.modifier("taches.json", lambda t: t.clear())
taches.demander("verification", "", {"offre_ids": ["prive"]})
assert taches.prendre() is None
assert taches.lister_taches("verification")[0]["statut"] == "erreur"
print("ok")
