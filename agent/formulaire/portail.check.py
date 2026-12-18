import ast
import re
import unicodedata
import urllib.parse
from pathlib import Path

SOURCE = Path(__file__).with_name("formulaire.py").read_text()
FONCTIONS = {"job_board", "hote_dans", "domaine_site", "ouvrir_avec_repli", "origine_sure", "locataire", "portail_lie",
             "lier_portail", "choisir_compte", "hote_ok", "meme_entreprise", "verifier_hote", "fusionner", "premier_mot"}
CONSTANTES = ("JOB_BOARDS", "MSG_", "PORTAILS_PARTAGES", "MOTS_PORTAIL", "RE_SPONTANEE", "RE_REFUS_COOKIES", "RE_DEPLIER", "RE_SANS_CHOIX", "ATS_CHEMIN", "MOTS_VIDES")


class Finir(Exception):
    pass


class Robot(Finir):
    pass


class Page:
    def __init__(self, url):
        self.url = url

    def is_closed(self):
        return False


COMPTES = {"careers.acme.com": ("moi", "x"), "www.jobteaser.com": ("jt", "y")}
noeuds = [n for n in ast.parse(SOURCE).body if (isinstance(n, ast.FunctionDef) and n.name in FONCTIONS)
          or (isinstance(n, ast.Assign) and any(getattr(t, "id", "").startswith(CONSTANTES) for t in n.targets))]
ns = {"re": re, "urllib": urllib, "Finir": Finir, "Robot": Robot, "schema_ok": lambda p: p.scheme == "https", "hote_local": lambda u: False,
      "unicodedata": unicodedata, "logiciel_connu": lambda u: False, "hote_declare": lambda u, x: False,
      "compte_de": lambda dom, etat: COMPTES.get(dom), "hote_page": lambda p: urllib.parse.urlsplit(p.url).hostname or "", "url_offre": lambda u: u}
exec(compile(ast.Module(noeuds, []), "formulaire.py", "exec"), ns)

assert ns["RE_DEPLIER"].search("Développer toutes les sections") and ns["RE_DEPLIER"].search("Expand all")
assert not ns["RE_DEPLIER"].search("Réduire toutes les sections")
champ = lambda t, actuelle, options=(): {"id": "x", "label": "L", "type": t, "requis": True, "options": list(options), "actuelle": actuelle}
garde = ns["fusionner"]([champ("email", "moi@exemple.fr"), champ("choix", "France", ["France"]), champ("choix", "Autre", ["France"]), champ("case", "")],
                        {"x": {"valeur": "", "a_completer": False}}, {})
assert [c["valeur"] for c in garde] == ["moi@exemple.fr", "France", None, None], garde
assert ns["fusionner"]([champ("texte", "ancien")], {"x": {"valeur": "nouveau"}}, {})[0]["valeur"] == "nouveau"
assert ns["fusionner"]([champ("texte", "ancien")], {"x": {"valeur": "", "confirme": True}}, {})[0]["valeur"] == ""
liste = lambda actuelle, choix: {**champ("texte", actuelle), "liste": True, "choix_liste": choix}
assert ns["fusionner"]([liste("Aucune sélection", ["M.", "Mme"])], {"x": {"valeur": None}}, {})[0]["valeur"] is None
assert ns["fusionner"]([liste("France", ["Belgique", "France"])], {"x": {"valeur": None}}, {})[0]["valeur"] == "France"
assert ns["fusionner"]([liste("Lyon", [])], {"x": {"valeur": None}}, {})[0]["valeur"] == "Lyon"
assert ns["fusionner"]([liste("", ["M.", "Mme"])], {"x": {"valeur": "M."}}, {})[0]["valeur"] == "M."
faux = ns["fusionner"]([liste("", ["M.", "Mme"])], {"x": {"valeur": "Monsieur", "confirme": True}}, {})[0]
assert faux["valeur"] is None and faux["a_completer"] and "M., Mme" in faux["note"], faux
assert ns["RE_SANS_CHOIX"].fullmatch("Aucune sélection") and ns["RE_SANS_CHOIX"].fullmatch("Select all") and not ns["RE_SANS_CHOIX"].fullmatch("Aucun")
assert ns["RE_SPONTANEE"].search("CANDIDATURE SPONTANÉE") and ns["RE_SPONTANEE"].search("Candidatures spontanées")
assert not ns["RE_SPONTANEE"].search("Toutes les offres")
for texte in ("Poursuivre sans accepter", "Tout refuser", "Reject all", "Decline all cookies", "Accepter uniquement les cookies nécessaires"):
    assert ns["RE_REFUS_COOKIES"].fullmatch(texte), texte
for texte in ("Tout accepter", "Paramétrer", "Accept all", "Refuser la candidature", "Postuler", "Refuser", "Decline", "Reject"):
    assert not ns["RE_REFUS_COOKIES"].fullmatch(texte), texte

SF = "https://career5.successfactors.eu/career?career_company=acme&company=acme&loginFlowRequired=true&_s_crb=x"
DOMS = ["careers.acme.com", "www.jobteaser.com"]
etat = {"portail_lie": None, "job_boards": []}
ns["lier_portail"]("https://careers.acme.com/fr/", Page(SF), DOMS, etat)
assert etat["portail_lie"] == ("careers.acme.com", "career5.successfactors.eu", "acme")
assert ns["choisir_compte"](SF, DOMS, etat) == ("career5.successfactors.eu", ("moi", "x"))
ns["verifier_hote"](Page(SF), "career5.successfactors.eu", etat)
for url in (SF.replace("company=acme", "company=autre"), "https://career5.successfactors.eu/career"):
    try:
        ns["verifier_hote"](Page(url), "career5.successfactors.eu", etat)
        raise AssertionError(url)
    except Finir:
        pass
    try:
        ns["choisir_compte"](url, DOMS, etat)
        raise AssertionError(url)
    except Finir:
        pass
for avant, cible in (("https://careers.acme.com/fr/", SF.replace("company=acme", "company=autre")),
                     ("https://www.jobteaser.com/fr/job/1", "https://career5.successfactors.eu/career?company=jobteaser"),
                     ("https://careers.acme.com/fr/", "https://evil.example/career?company=acme"),
                     ("https://www.hellowork.com/x", SF)):
    e = {"portail_lie": None, "job_boards": []}
    ns["lier_portail"](avant, Page(cible), DOMS, e)
    assert e["portail_lie"] is None, (avant, cible)

offre = {"entreprise": "Acme", "spontanee": True, "url": "https://www.acme.com/"}
assert ns["origine_sure"]("https://careers.acme.com/fr/", {"offre": offre}, {"declares": []}, "")
assert not ns["origine_sure"]("https://www.acme.com/", {"offre": offre}, {"declares": []}, "")
assert not ns["origine_sure"]("https://www.hellowork.com/acme", {"offre": offre}, {"declares": []}, "")
assert ns["origine_sure"]("https://jobs.lever.co/acme/88c753a2-e09d", {"offre": offre}, {"declares": []}, "")
assert not ns["origine_sure"]("https://jobs.lever.co/autre/88c753a2-e09d", {"offre": offre}, {"declares": []}, "")
assert not ns["origine_sure"]("https://jobs.lever.co/acmecorp/88c753a2-e09d", {"offre": offre}, {"declares": []}, "")
assert not ns["origine_sure"]("https://jobs.lever.co/acme", {"offre": offre}, {"declares": []}, "")
assert ns["origine_sure"]("https://jobs.lever.co/acmelabs/88c", {"offre": {**offre, "entreprise": "Acme Labs"}}, {"declares": []}, "")
assert not ns["origine_sure"]("https://www.welcometothejungle.com/fr/companies/acme/jobs/spontaneous", {"offre": offre}, {"declares": []}, "")

ouverts = []


def ouvrir(page, ctx, url, doms, etat):
    ouverts.append(url)
    if "bloque" in url:
        raise Robot("bloque")
    return page, {}


def essai(d, origine):
    ouverts.clear()
    ns["ouvrir_formulaire"] = ouvrir
    ns["chercher_origine"] = lambda d, etat, url: origine
    res = {}
    try:
        ns["ouvrir_avec_repli"](d, Page(""), None, [], {}, res)
        sortie = "ok"
    except Finir as e:
        sortie = f"{type(e).__name__}:{e}"
    return sortie, list(ouverts), res.get("depart")


CARRIERES = "https://careers.acme.com/fr/"
assert essai({"mode": "preparer", "offre": offre}, CARRIERES) == ("ok", [CARRIERES], CARRIERES)
assert essai({"mode": "preparer", "offre": offre}, "")[0].startswith("Finir:Pas de page de candidature spontanée")
assert essai({"mode": "envoyer", "offre": offre, "depart": CARRIERES, "url": SF}, "") == ("ok", [CARRIERES], CARRIERES)
assert essai({"mode": "preparer", "offre": {"url": "https://www.hellowork.com/x"}}, "https://careers.acme.com/job/1")[1] == ["https://careers.acme.com/job/1"]
assert essai({"mode": "preparer", "offre": {"url": "https://www.hellowork.com/x"}}, "")[0].startswith("Finir:Offre de job board")
assert essai({"mode": "envoyer", "offre": {"url": "https://www.hellowork.com/x"}, "url": "https://www.hellowork.com/x"}, "")[0].startswith("Finir:Préparation faite sur un job board")
assert essai({"mode": "envoyer", "offre": {"url": "https://bloque.acme.com/o"}, "depart": "https://careers.acme.com/o", "url": "https://careers.acme.com/apply"}, "")[1] == [
    "https://bloque.acme.com/o", "https://careers.acme.com/o"]
print("ok")
