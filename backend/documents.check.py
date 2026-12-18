import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fpdf import FPDF
from pypdf import PdfReader

import controles
import documents


def modele(avec_objet: bool, date: bool = False) -> bytes:
    pdf = FPDF(unit="pt", format="A4")
    pdf.add_page()
    pdf.set_margins(60, 0, 60)
    pdf.set_font("Helvetica", "B", 20)
    pdf.set_xy(60, 50)
    pdf.cell(0, 24, "LETTRE DE MOTIVATION")
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_xy(60, 130)
    pdf.cell(0, 14, "ENTREPRISE")
    pdf.set_font("Helvetica", "", 11)
    pdf.set_xy(60, 146)
    pdf.cell(0, 14, "ADRESSE ENTREPRISE")
    if avec_objet:
        pdf.set_xy(60, 200)
        pdf.set_font("Helvetica", "B", 11)
        pdf.write(14, "Objet :")
        pdf.set_font("Helvetica", "", 11)
        pdf.write(14, " candidature spontanee - stage DevOps et reseau cloud, d'avril a")
        pdf.set_xy(60, 214)
        pdf.write(14, "juillet 2027")
    if date:
        pdf.set_xy(60, 236)
        pdf.cell(0, 14, "Paris, le 15 decembre 2026")
    pdf.set_xy(60, 260)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 14, "Madame, Monsieur,")
    pdf.set_font("Helvetica", "", 11)
    pdf.set_xy(60, 290)
    pdf.multi_cell(0, 14, "Je vous ecris pour vous proposer ma candidature a un stage dans votre entreprise. " * 4)
    pdf.set_xy(60, 420)
    pdf.cell(0, 14, "Cordialement, Alain")
    return bytes(pdf.output())


def lettre(objet: str | None) -> str:
    entete = "LETTRE DE MOTIVATION\n\nAcme\nParis\n\n" + (objet + "\n\n" if objet else "")
    return entete + "Madame, Monsieur,\n\nVoici le nouveau corps de la lettre pour Acme.\n\nCordialement, Alain"


def texte_de(pdf: bytes) -> str:
    return " ".join(documents.mots(PdfReader(io.BytesIO(pdf)).pages[0].extract_text()))


sortie = documents.pdf_sur_modele(lettre("Objet : candidature a votre offre de stage en infrastructure"), modele(True), "Acme", "Paris")
assert sortie is not None
texte = texte_de(sortie)
assert "candidature a votre offre de stage en infrastructure" in texte
assert "candidature spontanee" not in texte
assert "juillet 2027" not in texte
assert "nouveau corps" in texte

assert documents.pdf_sur_modele(lettre(None), modele(True), "Acme", "Paris") is None

assert documents.pdf_sur_modele(lettre("Objet : candidature a votre offre de stage"), modele(True, True), "Acme", "Paris") is None

sans = documents.pdf_sur_modele(lettre(None), modele(False), "Acme", "Paris")
assert sans is not None
assert "ACME" in " ".join(PdfReader(io.BytesIO(sans)).pages[0].extract_text().split())

def modele_court(pied: bool) -> bytes:
    pdf = FPDF(unit="pt", format="A4")
    pdf.add_page()
    pdf.set_margins(60, 0, 60)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_xy(60, 50)
    pdf.cell(0, 14, "Camille Test")
    pdf.set_xy(60, 130)
    pdf.cell(0, 14, "ENTREPRISE")
    pdf.set_font("Helvetica", "", 11)
    pdf.set_xy(60, 146)
    pdf.cell(0, 14, "ADRESSE ENTREPRISE")
    pdf.set_xy(60, 260)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 14, "Madame, Monsieur,")
    pdf.set_font("Helvetica", "", 11)
    for y in (290, 332, 374):
        pdf.set_xy(60, y)
        pdf.cell(0, 14, "Texte a remplacer.")
        pdf.set_xy(60, y + 14)
        pdf.cell(0, 14, "Suite du texte.")
    pdf.set_xy(60, 520)
    pdf.cell(0, 14, "Camille Test")
    if pied:
        pdf.set_xy(60, 740)
        pdf.cell(0, 14, "Association Exemple - exemple.fr")
    return bytes(pdf.output())


def lettre_longue() -> str:
    paragraphes = ["Premier paragraphe de la lettre pour Acme, assez long pour passer sur deux lignes dans le modele." for _ in range(5)]
    return "Camille Test\n\nAcme\nParis\n\nMadame, Monsieur,\n\n" + "\n\n".join(paragraphes) + "\n\nCamille Test\n"


def tailles_de(pdf: bytes, mot: str) -> set:
    tailles = set()
    PdfReader(io.BytesIO(pdf)).pages[0].extract_text(visitor_text=lambda t, cm, tm, f, sz: tailles.add(round(sz * abs(tm[0] or 1) * abs(cm[0]), 2)) if mot in t else None)
    return tailles


for pied in (False, True):
    sortie = documents.pdf_sur_modele(lettre_longue(), modele_court(pied), "Acme", "Paris")
    assert sortie is not None
    assert tailles_de(sortie, "Premier") == {11.0}
    assert texte_de(sortie).count("camille test") == 2
    assert texte_de(sortie).count("association exemple") == int(pied)


MARINE = (27 / 255, 42 / 255, 78 / 255)
GRIS = (75 / 255, 85 / 255, 99 / 255)
CORPS = (31 / 255, 35 / 255, 40 / 255)


def modele_style(inter: bool, lignes_objet: int) -> bytes:
    pdf = documents.creer_fpdf(inter, unit="pt", format="A4")
    pdf.add_page()
    pdf.c_margin = 0
    famille = documents.POLICE_INTER if inter else documents.POLICE

    def ecrire(y, texte, gras, couleur, x=50):
        pdf.set_font(famille, "B" if gras else "", 11)
        pdf.set_text_color(*(round(v * 255) for v in couleur))
        pdf.text(x, y, texte)

    ecrire(130, "ENTREPRISE", True, MARINE)
    ecrire(146, "ADRESSE ENTREPRISE", False, GRIS)
    ecrire(200, "Objet :", True, MARINE)
    ecrire(200, "candidature a remplacer", False, MARINE, 100)
    for n in range(1, lignes_objet):
        ecrire(200 + 14 * n, "suite de l'objet", False, MARINE)
    haut = 200 + 14 * (lignes_objet - 1) + 30
    ecrire(haut, "Madame, Monsieur,", True, MARINE)
    for n, y in enumerate((haut + 30, haut + 44, haut + 72, haut + 86, haut + 114, haut + 128)):
        ecrire(y, f"Texte du modele numero {n}.", False, CORPS)
    ecrire(640, "Camille Test", True, MARINE)
    return bytes(pdf.output())


def lettre_style(objet: str) -> str:
    paragraphes = ["Premier paragraphe de la lettre pour Acme.", "Second paragraphe de la lettre.", "Dernier paragraphe de la lettre."]
    return "Camille Test\n\nAcme\nParis\n\n" + objet + "\n\nMadame, Monsieur,\n\n" + "\n\n".join(paragraphes) + "\n\nCamille Test\n"


def lignes_de(pdf: bytes) -> dict:
    page = PdfReader(io.BytesIO(pdf)).pages[0]
    contenu = documents.ContentStream(page.get_contents(), PdfReader(io.BytesIO(pdf)), "bytes")
    segments = []
    documents.parcourir(contenu, page["/Resources"].get_object(), documents.IDENTITE, None, segments, {}, documents.nouveau_suivi())
    return {l["texte"]: l for l in documents.regrouper_lignes(segments)}


def proche(a: tuple, b: tuple) -> bool:
    return all(abs(x - y) < 0.01 for x, y in zip(a, b))


for base, attendu in (("LZZZAX+Inter18pt-Bold", True), ("Inter-Bold", True), ("Inter", True), ("TBGXER+inter18pt-Regular", True), ("Interstate-Regular", False), ("ABCDEF+Intermezzo", False), ("Arial", False)):
    assert documents.nom_inter(base) == attendu, base

OBJET_COURT = "Objet : candidature spontanee"
OBJET_LONG = "Objet : candidature spontanee pour un stage en administration systemes, reseaux et cloud, de fevrier a mai 2027 a Bordeaux ou ailleurs"
for inter in (True, False):
    resultat = documents.pdf_sur_modele(lettre_style(OBJET_COURT), modele_style(inter, 1), "Acme", "Paris")
    assert resultat is not None
    polices = [str(p.get_object()["/BaseFont"]) for p in PdfReader(io.BytesIO(resultat)).pages[0]["/Resources"]["/Font"].values()]
    assert any("Inter" in p for p in polices) == inter
    assert any("LiberationSans" in p for p in polices) == (not inter)
    assert not controles.polices_non_incluses(resultat)
    lignes = lignes_de(resultat)
    assert proche(lignes["ACME"]["couleur"], MARINE) and lignes["ACME"]["gras"]
    assert proche(lignes["PARIS"]["couleur"], GRIS) and not lignes["PARIS"]["gras"]
    assert proche(lignes["Madame, Monsieur,"]["couleur"], MARINE) and lignes["Madame, Monsieur,"]["gras"]
    assert proche(lignes["Premier paragraphe de la lettre pour Acme."]["couleur"], CORPS)
    assert not lignes["Premier paragraphe de la lettre pour Acme."]["gras"]
    assert proche(lignes["Camille Test"]["couleur"], MARINE) and lignes["Camille Test"]["gras"]
    objet = lignes["Objet : candidature spontanee"]
    assert [s["gras"] for s in objet["segments"]] == [True, False]

for lignes_objet, objet_lettre in ((2, OBJET_COURT), (1, OBJET_LONG), (1, OBJET_COURT)):
    resultat = documents.pdf_sur_modele(lettre_style(objet_lettre), modele_style(True, lignes_objet), "Acme", "Paris")
    assert resultat is not None
    lignes = lignes_de(resultat)
    objet = [l for t, l in lignes.items() if t.startswith("Objet")][0]
    suite = [l for t, l in lignes.items() if t.startswith("Madame")][0]
    dernier_objet = min((l for t, l in lignes.items() if l["y"] < objet["y"] + 1 and l["y"] > suite["y"]), key=lambda l: l["y"])
    assert abs((dernier_objet["y"] - suite["y"]) - 30) < 1.5, (lignes_objet, dernier_objet["y"] - suite["y"])

resultat = documents.pdf_sur_modele(lettre_style("Objet : candidature spontanee,\nd'avril a aout 2027"), modele_style(True, 2), "Acme", "Paris")
assert resultat is not None
lignes = lignes_de(resultat)
assert "Objet : candidature spontanee," in lignes and "d'avril a aout 2027" in lignes
assert "suite de l'objet" not in lignes


def toutes_incluses(pdf: bytes, nom: str = "") -> bool:
    polices = []
    for page in PdfReader(io.BytesIO(pdf)).pages:
        for p in page["/Resources"].get("/Font", {}).values():
            p = p.get_object()
            if nom not in p["/BaseFont"]:
                continue
            d = p["/DescendantFonts"][0].get_object() if "/DescendantFonts" in p else p
            polices.append(d.get("/FontDescriptor") is not None and any(k in d["/FontDescriptor"].get_object() for k in ("/FontFile2", "/FontFile3")))
    return bool(polices) and all(polices)


assert toutes_incluses(sortie, "LiberationSans")
assert toutes_incluses(sans, "LiberationSans")
assert toutes_incluses(documents.pdf_lettre_simple("Voilà une lettre, élève à Noël.")) is True
assert toutes_incluses(documents.pdf_cv("# Nom\n## Expérience\n- Ingénieur\nTexte")) is True
assert "Voilà" in PdfReader(io.BytesIO(documents.pdf_lettre_simple("Voilà une lettre, élève à Noël."))).pages[0].extract_text()

print("documents.check.py ok")
