import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fpdf import FPDF
from pypdf import PdfReader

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

print("documents.check.py ok")
