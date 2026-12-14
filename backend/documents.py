import os
import re
import smtplib
import ssl
import unicodedata
from datetime import date
from email.message import EmailMessage
from email.utils import formataddr
from urllib.parse import quote

from fpdf import FPDF

MARQUEUR_LETTRE = "=== LETTRE ==="
MARQUEUR_CV = "=== CV ==="
MOIS = [
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
]


def date_en_francais(jour: date) -> str:
    return f"{jour.day} {MOIS[jour.month - 1]} {jour.year}"


def sans_marqueur_partiel(texte: str, marqueur: str) -> str:
    for taille in range(len(marqueur) - 1, 0, -1):
        if texte.endswith(marqueur[:taille]):
            return texte[:-taille]
    return texte


def decouper(brut: str) -> tuple[str, str]:
    brut = brut.replace("\r\n", "\n")
    debut = brut.find(MARQUEUR_LETTRE)
    if debut >= 0:
        brut = brut[debut + len(MARQUEUR_LETTRE):]
    elif MARQUEUR_LETTRE.startswith(brut.strip()):
        return "", ""
    fin = brut.find(MARQUEUR_CV)
    if fin < 0:
        return sans_marqueur_partiel(brut, MARQUEUR_CV).strip(), ""
    return brut[:fin].strip(), brut[fin + len(MARQUEUR_CV):].strip()


def nettoyer_nom(nom: str, defaut: str) -> str:
    propre = re.sub(r'[\\/:*?"<>|\x00-\x1f]', " ", nom)
    propre = re.sub(r"\s+", " ", propre).strip(" .")
    return propre[:150] or defaut


def entete_fichier(nom: str) -> str:
    ascii_nom = unicodedata.normalize("NFKD", nom).encode("ascii", "ignore").decode().replace('"', "")
    return f"inline; filename=\"{ascii_nom or 'document.pdf'}\"; filename*=UTF-8''{quote(nom)}"


def nouveau_pdf(marge: int) -> FPDF:
    pdf = FPDF(format="A4")
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_margins(marge, marge, marge)
    pdf.set_auto_page_break(True, marge)
    pdf.add_page()
    return pdf


def compatible(texte: str) -> str:
    return texte.replace("\t", "    ").encode("cp1252", "replace").decode("cp1252")


def ligne(pdf: FPDF, hauteur: float, texte: str) -> None:
    pdf.multi_cell(0, hauteur, compatible(texte), new_x="LMARGIN", new_y="NEXT")


def pdf_lettre(texte: str) -> bytes:
    pdf = nouveau_pdf(25)
    pdf.set_font("Helvetica", size=11)
    for l in texte.replace("\r\n", "\n").split("\n"):
        if l.strip():
            ligne(pdf, 5.5, l)
        else:
            pdf.ln(5.5)
    return bytes(pdf.output())


def pdf_cv(texte: str) -> bytes:
    pdf = nouveau_pdf(20)
    for l in texte.replace("\r\n", "\n").split("\n"):
        if l.startswith("## "):
            pdf.ln(2)
            pdf.set_font("Helvetica", "B", 12)
            ligne(pdf, 6, l[3:])
            y = pdf.get_y()
            pdf.line(pdf.l_margin, y, pdf.w - pdf.r_margin, y)
            pdf.ln(2)
        elif l.startswith("# "):
            pdf.set_font("Helvetica", "B", 18)
            ligne(pdf, 8, l[2:])
            pdf.ln(1)
        elif l.startswith("- "):
            pdf.set_font("Helvetica", size=10)
            pdf.set_x(pdf.l_margin + 4)
            pdf.cell(4, 4.8, compatible("•"))
            ligne(pdf, 4.8, l[2:])
        elif l.strip():
            pdf.set_font("Helvetica", size=10)
            ligne(pdf, 4.8, l)
        else:
            pdf.ln(3)
    return bytes(pdf.output())


def configuration_smtp():
    hote = os.environ.get("SMTP_HOST", "")
    utilisateur = os.environ.get("SMTP_USER", "")
    mot_de_passe = os.environ.get("SMTP_PASSWORD", "")
    if not (hote and utilisateur and mot_de_passe):
        return None
    try:
        port = int(os.environ.get("SMTP_PORT") or 587)
    except ValueError:
        port = 587
    return {
        "hote": hote,
        "port": port,
        "utilisateur": utilisateur,
        "mot_de_passe": mot_de_passe,
        "expediteur": os.environ.get("MAIL_FROM") or utilisateur,
    }


def expediteur() -> str | None:
    config = configuration_smtp()
    return config["expediteur"] if config else None


def envoyer_mail(config: dict, nom: str, destinataire: str, objet: str, corps: str, pieces: list[tuple[str, bytes]]) -> None:
    message = EmailMessage()
    message["From"] = formataddr((nom, config["expediteur"]))
    message["To"] = destinataire
    message["Subject"] = objet
    message.set_content(corps)
    for nom_fichier, contenu in pieces:
        message.add_attachment(contenu, maintype="application", subtype="pdf", filename=nom_fichier)
    contexte = ssl.create_default_context()
    if config["port"] == 465:
        serveur = smtplib.SMTP_SSL(config["hote"], config["port"], timeout=30, context=contexte)
    else:
        serveur = smtplib.SMTP(config["hote"], config["port"], timeout=30)
    with serveur:
        if config["port"] != 465:
            serveur.starttls(context=contexte)
        serveur.login(config["utilisateur"], config["mot_de_passe"])
        serveur.send_message(message)
