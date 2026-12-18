import io
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi import HTTPException
from fpdf import FPDF
from pypdf import PdfReader, PdfWriter

import controles
import documents
import main
import stockage
import taches
from modeles import AgentTacheEntree, ControleEntree, EnvoiEntree


def code(fonction, *args):
    try:
        fonction(*args)
    except HTTPException as e:
        return e.status_code, e.detail
    return None


def pdf_helvetica(texte: str) -> bytes:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    pdf.multi_cell(0, 6, texte)
    return bytes(pdf.output())


def sans_producteur(contenu: bytes) -> bytes:
    ecrivain = PdfWriter(clone_from=PdfReader(io.BytesIO(contenu)))
    ecrivain.add_metadata({"/Producer": "Outil du candidat"})
    sortie = io.BytesIO()
    ecrivain.write(sortie)
    return sortie.getvalue()


def gravites(trouves):
    return sorted((p["gravite"], p["ou"]) for p in trouves)


offre = {"entreprise": "Acme Group SAS", "titre": "Stage réseau", "lieu": "Paris", "type": "stage", "spontanee": False, "description": ""}
bonne = "Madame, Monsieur,\n\nJe candidate chez Acme pour un stage de réseau. Nous nous voyons bientôt, vous vous souvenez de 2026 2026.\n\nCordialement"

trouves, texte, _ = controles.analyser(offre, "Candidature", "Bonjour", documents.pdf_lettre_simple(bonne), None)
assert trouves == [], trouves

trouves, _, _ = controles.analyser(offre, "Objet [Entreprise]", "Bonjour {poste}", documents.pdf_lettre_simple("Chez Acme.\n\n[Nom du poste] et {poste}"), None)
assert gravites(trouves) == [("bloquant", "lettre"), ("bloquant", "lettre"), ("bloquant", "mail"), ("bloquant", "mail")], trouves

trouves, _, _ = controles.analyser(offre, "ok", "ok", documents.pdf_lettre_simple("Acme\nENTREPRISE\n\nADRESSE ENTREPRISE\n\nE N T R E P R I S E\n\nTexte"), None)
assert len([p for p in trouves if p["gravite"] == "bloquant"]) == 3, trouves

trouves, _, _ = controles.analyser(offre, "ok", "ok", documents.pdf_lettre_simple("Je suis très très motivé chez Beta. Page [1] et 12 12."), None)
assert gravites(trouves) == [("attention", "lettre"), ("attention", "lettre")], trouves
assert not any("[1]" in p["extrait"] for p in trouves)

trouves, _, _ = controles.analyser(offre, "ok", "ok", documents.pdf_lettre_simple("Acme " + "mot suivant " * 600), None)
assert any("pages" in p["probleme"] for p in trouves) and all(p["gravite"] == "attention" for p in trouves)

trouves, _, texte_cv = controles.analyser(offre, "ok", "ok", documents.pdf_lettre_simple("Chez Acme."), documents.pdf_cv("# Nom\n- Outil [à compléter]"))
assert gravites(trouves) == [("attention", "cv")] and "Outil" in texte_cv

helvetica = pdf_helvetica("Acme et le reste de la lettre.")
assert controles.polices_non_incluses(helvetica) and controles.genere_par_l_app(helvetica)
trouves, _, _ = controles.analyser(offre, "ok", "ok", helvetica, None)
assert gravites(trouves) == [("bloquant", "lettre")]
origine = sans_producteur(helvetica)
assert not controles.genere_par_l_app(origine)
trouves, _, _ = controles.analyser(offre, "ok", "ok", documents.pdf_lettre_simple("Chez Acme."), origine)
assert gravites(trouves) == [("attention", "cv")], trouves
assert not controles.polices_non_incluses(documents.pdf_lettre_simple("Chez Acme."))

assert controles.noyau_entreprise("Société Générale S.A.S.") == "societegenerale"
assert controles.noyau_entreprise("L'Oréal Group France") == "loreal"

stockage.modifier("offres.json", lambda o: o.append({**stockage.offre_defaut(), **offre, "id": "o1", "url": "https://x.fr/1", "notes": "", "statut": "enregistree"}))
stockage.modifier("profil.json", lambda p: p.update(nom="Camille Test"))
stockage.modifier("lettres.json", lambda l: l.update(o1={"statut": "prete", "lettre": bonne, "cv": "# Camille\n- Réseau", "maj_le": "2026-12-17T10:00:00+00:00"}))

envois = []
documents.configuration_smtp = lambda: {"expediteur": "a@example.org", "hote": "h", "port": 465, "utilisateur": "u", "mot_de_passe": "m"}
documents.envoyer_mail = lambda *args, **kwargs: envois.append(args)

lettre_cassee = "Madame, Monsieur,\n\nChez [Entreprise] je candidate.\n\nCordialement"
stockage.modifier("lettres.json", lambda l: l["o1"].update(lettre=lettre_cassee))
corps = dict(a="rh@example.org", objet="Candidature", corps="Bonjour", cv="adapte")
statut, detail = code(main.envoyer_candidature, "o1", EnvoiEntree(**corps))
assert statut == 409 and detail.startswith("Contrôle : Repère non rempli"), (statut, detail)
assert envois == [] and stockage.lire("profil.json")["envois"] == []
assert main.envoyer_candidature("o1", EnvoiEntree(**corps, forcer=True))["envoyee_a"] == "rh@example.org"
assert len(envois) == 1 and len(stockage.lire("profil.json")["envois"]) == 1

statut, detail = code(main.envoyer_candidature, "o1", EnvoiEntree(**{**corps, "objet": "Objet {poste}"}, relance=True))
assert statut == 409 and "{poste}" in detail
assert code(main.envoyer_candidature, "o1", EnvoiEntree(**corps, relance=True))[0] == 409
assert main.envoyer_candidature("o1", EnvoiEntree(**corps, relance=True, forcer=True))["envoyee_a"] == "rh@example.org"
assert len(envois) == 2

stockage.modifier("formulaires.json", lambda f: f.update(o1={"statut": "a_valider", "maj_le": "x", "champs": [{"type": "fichier", "fichier": "lettre", "a_completer": False, "requis": True, "label": "Lettre", "id": "l"}]}))
statut, detail = code(main.valider_formulaire, "o1")
assert statut == 409 and detail.startswith("Contrôle :")
assert code(main.valider_formulaire, "o1", main.ValiderEntree(forcer=True)) is None
stockage.modifier("formulaires.json", lambda f: f["o1"].update(statut="a_valider", champs=[{"type": "texte", "fichier": None, "a_completer": False, "requis": False, "label": "Nom", "id": "n"}]))
assert code(main.valider_formulaire, "o1") is None

stockage.modifier("lettres.json", lambda l: l["o1"].update(lettre=bonne, statut="en_cours"))
assert code(controles.demander_controle, "o1", ControleEntree(a="", objet="Candidature", corps="Bonjour", cv="adapte"))[0] == 400
stockage.modifier("lettres.json", lambda l: l["o1"].update(statut="prete"))
assert controles.lire_controle("o1")["statut"] == "aucun"

vue = controles.demander_controle("o1", ControleEntree(a="rh@example.org", objet="Candidature", corps="Bonjour", cv="adapte"))
assert vue["statut"] == "demandee" and vue["pour"]["lettre_maj_le"] == "2026-12-17T10:00:00+00:00" and vue["automatiques"] == []
assert code(controles.demander_controle, "o1", ControleEntree(a="", objet="x", corps="y", cv="adapte"))[0] == 409

prise = taches.prendre_demande_tache()
assert prise["type"] == "controle" and prise["contexte"]["lettre"].startswith("Madame") and prise["contexte"]["mail"]["objet"] == "Candidature"
assert prise["contexte"]["offre"]["spontanee"] is False and prise["contexte"]["nom"] == "Camille Test"
resultat = {"problemes": [
    {"gravite": "attention", "ou": "mail", "extrait": "Bonjour", "probleme": "Sec", "correction": "x"},
    {"gravite": "bloquant", "ou": "lettre", "extrait": "n i c h e", "probleme": "Inventé", "correction": "x"},
    {"gravite": "bloquant", "ou": "lettre", "extrait": "Je candidate CHEZ  acme", "probleme": "Réel", "correction": "x"},
]}
assert taches.enregistrer_tache_agent(prise["id"], AgentTacheEntree(jeton=prise["jeton"], statut="ok", resultat=resultat)) == {"ok": True}
vue = controles.lire_controle("o1")
assert vue["statut"] == "ok" and vue["le"]
assert [(p["probleme"], p["gravite"]) for p in vue["problemes"]] == [("Réel", "bloquant"), ("Sec", "attention"), ("Inventé", "attention")], vue["problemes"]

controles.demander_controle("o1", ControleEntree(a="rh@example.org", objet="Candidature", corps="Bonjour", cv="adapte"))
prise = taches.prendre_demande_tache()
taches.enregistrer_tache_agent(prise["id"], AgentTacheEntree(jeton=prise["jeton"], statut="erreur", erreur="boom"))
vue = controles.lire_controle("o1")
assert vue["statut"] == "erreur" and vue["erreur"] == "boom" and vue["problemes"] == []

main.supprimer_offre("o1")
assert stockage.lire("controles.json") == {} and taches.lister_taches("controle", None) == []

from modeles import EMAIL, email_ou_vide, url_ou_vide

f = main.origine_etrangere
assert not f(None, "10.0.0.5:8000") and not f("http://10.0.0.5:8080", "10.0.0.5:8000") and not f("http://App.Example", "app.example")
assert not f("http://[::1]:5173", "[::1]:8000") and f("null", "x") and f("http://evil.example", "app.example") and f("http://[::2]", "[::1]")

for mauvais in ("a@b.fr?x=1", "a@b.fr&c", "a b@c.fr", "a@b.fr,c@d.fr", "a@b.fr;c", "<a@b.fr>", "a#@b.fr", "a%@b.fr"):
    assert not EMAIL.match(mauvais), mauvais
assert EMAIL.match("a.b+c@d.example.fr")
assert email_ou_vide("a@" + "b" * 250 + ".fr") == "" and url_ou_vide("https://a.fr/" + "x" * 2000) == "" and url_ou_vide("https://a.fr/x") == "https://a.fr/x"

stockage.modifier("offres.json", lambda o: o.append({**stockage.offre_defaut(), **offre, "id": "o2", "url": "https://x.fr/2", "notes": "", "statut": "nouvelle", "spontanee": True}))
main.demander_lettre = lambda identifiant: None
main.modifier_offre("o2", main.OffreModif(statut="enregistree"))
assert stockage.lire("formulaires.json")["o2"]["statut"] == "a_preparer"
stockage.modifier("offres.json", lambda o: o.append({**stockage.offre_defaut(), **offre, "id": "o3", "url": "https://x.fr/3", "notes": "", "statut": "nouvelle", "spontanee": True, "email": "rh@x.fr"}))
main.modifier_offre("o3", main.OffreModif(statut="enregistree"))
assert "o3" not in stockage.lire("formulaires.json")

main.signaler = lambda *args: None
tache = main.prendre_demande_formulaire()
assert tache["mode"] == "preparer" and tache["depart"] == ""
jeton = tache["jeton"]
main.enregistrer_formulaire_agent("o2", main.AgentFormulaireEntree(jeton=jeton, statut="a_valider", url="https://x.fr/final", depart="https://x.fr/carrieres"))
assert stockage.lire("formulaires.json")["o2"]["depart"] == "https://x.fr/carrieres"
main.valider_formulaire("o2")
tache = main.prendre_demande_formulaire()
assert tache["mode"] == "envoyer" and tache["depart"] == "https://x.fr/carrieres" and tache["url"] == "https://x.fr/final"

print("controles.check.py ok")
