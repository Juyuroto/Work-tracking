import io
import logging
import math
import os
import re
import smtplib
import ssl
import unicodedata
from collections import Counter
from datetime import date
from email.message import EmailMessage
from email.utils import formataddr
from urllib.parse import quote

from fpdf import FPDF
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ContentStream
from pypdf.generic._font import Font

journal = logging.getLogger(__name__)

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


def pdf_lettre_simple(texte: str) -> bytes:
    pdf = nouveau_pdf(25)
    pdf.set_font("Helvetica", size=11)
    for l in texte.replace("\r\n", "\n").split("\n"):
        if l.strip():
            ligne(pdf, 5.5, l)
        else:
            pdf.ln(5.5)
    return bytes(pdf.output())


IDENTITE = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
TAILLE_MIN = 7.5
PROFONDEUR_MAX = 5
BUDGET_OPERATIONS = 200_000
SALUTATION = re.compile(r"^(madame|monsieur|messieurs|bonjour|dear|cher|chere|hello)\b")


def sans_accents(texte: str) -> str:
    return unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()


def est_salutation(texte: str) -> bool:
    return bool(SALUTATION.match(re.sub(r"\s+", " ", sans_accents(texte)).strip().lower()))


def compact(texte: str) -> str:
    return re.sub(r"\s+", "", sans_accents(texte)).upper()


class PdfHostile(Exception):
    pass


def produit(m1, m2) -> tuple:
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (
        a1 * a2 + b1 * c2, a1 * b2 + b1 * d2,
        c1 * a2 + d1 * c2, c1 * b2 + d1 * d2,
        e1 * a2 + f1 * c2 + e2, e1 * b2 + f1 * d2 + f2,
    )


def texte_et_deplacement(operandes: list, operateur: bytes, police) -> tuple[str, float]:
    if operateur == b"TJ":
        elements = operandes[0]
    elif operateur == b'"':
        elements = [operandes[2]]
    else:
        elements = [operandes[0]]
    pieces, deplacement = [], 0.0
    for element in elements:
        if isinstance(element, (int, float)):
            deplacement -= float(element)
            if pieces:
                pieces[-1][1] -= float(element)
        elif isinstance(element, str):
            pieces.append([element, 0.0])
        elif isinstance(element, bytes):
            decode = "".join(police.get_unicode_characters(police.decode(element))) if police else element.decode("latin-1")
            pieces.append([decode, 0.0])
    isoles = len(pieces) >= 3 and sum(len(p[0]) <= 1 for p in pieces) * 2 > len(pieces)
    seuil = 200 + (mediane([p[1] for p in pieces]) if isoles else 0)
    texte = ""
    for morceau, ecart in pieces:
        texte += morceau
        if ecart > seuil and not texte.endswith(" "):
            texte += " "
    return texte, deplacement


def nouveau_suivi() -> dict:
    return {"operations": 0, "chemin": set(), "polices": {}}


def parcourir(flux, ressources, ctm, lecteur, segments, formes, suivi, profondeur=0) -> None:
    def police(nom):
        cle = (id(ressources), nom)
        if cle not in suivi["polices"]:
            try:
                suivi["polices"][cle] = Font.from_font_resource(ressources["/Font"][nom].get_object())
            except Exception:
                suivi["polices"][cle] = None
        return suivi["polices"][cle]

    etat = {"nom": None, "fs": 0.0, "tc": 0.0, "tw": 0.0, "tz": 1.0, "tl": 0.0}
    pile = []
    tm = tlm = IDENTITE

    def deplacer(tx, ty):
        nonlocal tm, tlm
        tlm = produit((1.0, 0.0, 0.0, 1.0, tx, ty), tlm)
        tm = tlm

    for i, (operandes, operateur) in enumerate(flux.operations):
        suivi["operations"] += 1
        if suivi["operations"] > BUDGET_OPERATIONS:
            raise PdfHostile()
        try:
            if operateur == b"q":
                pile.append((ctm, dict(etat)))
            elif operateur == b"Q" and pile:
                ctm, etat = pile.pop()
            elif operateur == b"cm":
                ctm = produit(tuple(float(v) for v in operandes), ctm)
            elif operateur == b"BT":
                tm = tlm = IDENTITE
            elif operateur == b"Tf":
                etat["nom"], etat["fs"] = operandes[0], float(operandes[1])
            elif operateur == b"Tc":
                etat["tc"] = float(operandes[0])
            elif operateur == b"Tw":
                etat["tw"] = float(operandes[0])
            elif operateur == b"Tz":
                etat["tz"] = float(operandes[0]) / 100
            elif operateur == b"TL":
                etat["tl"] = float(operandes[0])
            elif operateur == b"Td":
                deplacer(float(operandes[0]), float(operandes[1]))
            elif operateur == b"TD":
                etat["tl"] = -float(operandes[1])
                deplacer(float(operandes[0]), float(operandes[1]))
            elif operateur == b"Tm":
                tm = tlm = tuple(float(v) for v in operandes)
            elif operateur == b"T*":
                deplacer(0.0, -etat["tl"])
            elif operateur in (b"Tj", b"TJ", b"'", b'"'):
                if operateur in (b"'", b'"'):
                    if operateur == b'"':
                        etat["tw"], etat["tc"] = float(operandes[0]), float(operandes[1])
                    deplacer(0.0, -etat["tl"])
                fonte = police(etat["nom"])
                texte, noyau = texte_et_deplacement(operandes, operateur, fonte)
                largeur = fonte.get_text_width(texte) if fonte and texte else 0.0
                tx = ((largeur - noyau) / 1000 * etat["fs"] + etat["tc"] * len(texte) + etat["tw"] * texte.count(" ")) * etat["tz"]
                m = produit(tm, ctm)
                echelle_x, echelle_y = math.hypot(m[0], m[1]), math.hypot(m[2], m[3])
                if texte.strip() and etat["fs"] > 0 and echelle_x > 0 and abs(m[1]) < 1e-3 * echelle_x and abs(m[2]) < 1e-3 * echelle_y:
                    segments.append({
                        "flux": flux, "i": i, "texte": texte, "x": m[4], "y": m[5],
                        "droite": m[4] + tx * echelle_x, "taille": etat["fs"] * echelle_y,
                        "tc": etat["tc"] * etat["tz"] * echelle_x,
                    })
                tm = produit((1.0, 0.0, 0.0, 1.0, tx, 0.0), tm)
            elif operateur == b"Do" and profondeur < PROFONDEUR_MAX:
                objet = ressources["/XObject"][operandes[0]].get_object()
                if objet.get("/Subtype") == "/Form":
                    if id(objet) in suivi["chemin"]:
                        raise PdfHostile()
                    if id(objet) not in formes:
                        formes[id(objet)] = (objet, ContentStream(objet, lecteur, "bytes"))
                    matrice = tuple(float(v) for v in objet.get("/Matrix", IDENTITE))
                    interne = objet.get("/Resources")
                    suivi["chemin"].add(id(objet))
                    try:
                        parcourir(
                            formes[id(objet)][1], interne.get_object() if interne is not None else ressources,
                            produit(matrice, ctm), lecteur, segments, formes, suivi, profondeur + 1,
                        )
                    finally:
                        suivi["chemin"].discard(id(objet))
        except PdfHostile:
            raise
        except Exception:
            continue


def texte_de_ligne(segments: list[dict]) -> str:
    taille = segments[0]["taille"]
    ecarts = [b["x"] - a["droite"] for a, b in zip(segments, segments[1:])]
    seuil = 0.1 * taille
    if len(segments) >= 3 and sum(len(s["texte"].strip()) <= 1 for s in segments) * 2 > len(segments):
        seuil = mediane(ecarts) + 0.2 * taille
    texte = segments[0]["texte"].strip()
    for ecart, s in zip(ecarts, segments[1:]):
        texte += (" " if ecart > seuil else "") + s["texte"].strip()
    return texte


def normaliser_espacement(texte: str) -> str:
    lignes = []
    for l in texte.split("\n"):
        jetons = l.split()
        if len(jetons) >= 6 and sum(len(j) == 1 for j in jetons) * 5 >= len(jetons) * 4:
            l = " ".join(re.sub(r"\s+", "", mot) for mot in re.split(r" {2,}", l.strip()))
        lignes.append(l)
    return "\n".join(lignes)


def regrouper_lignes(segments: list[dict]) -> list[dict]:
    lignes = []
    for s in sorted(segments, key=lambda s: (-s["y"], s["x"])):
        if lignes and abs(lignes[-1]["y"] - s["y"]) <= 0.3 * s["taille"]:
            lignes[-1]["segments"].append(s)
        else:
            lignes.append({"y": s["y"], "segments": [s]})
    for l in lignes:
        l["segments"].sort(key=lambda s: s["x"])
        l["x"] = l["segments"][0]["x"]
        l["droite"] = max(s["droite"] for s in l["segments"])
        l["texte"] = texte_de_ligne(l["segments"])
    return lignes


def mode(valeurs: list[float], decimales: int) -> float:
    compte = Counter(round(v, decimales) for v in valeurs)
    return max(compte.items(), key=lambda kv: (kv[1], -kv[0]))[0]


def mediane(valeurs: list[float]) -> float:
    tries = sorted(valeurs)
    return tries[len(tries) // 2]


def ecarts_de(corps: list[dict]) -> list[float]:
    return [round(a["y"] - b["y"], 1) for a, b in zip(corps, corps[1:])]


def mesurer_paragraphe(ecarts: list[float], interligne: float) -> float:
    grands = [e for e in ecarts if e > 1.25 * interligne]
    return mediane(grands) if grands else 2 * interligne


def mesurer_gabarit(lignes: list[dict], largeur: float) -> dict | None:
    debut = next((n for n, l in enumerate(lignes) if est_salutation(l["texte"])), None)
    if debut is None:
        return None
    salutation = lignes[debut]
    gauche = salutation["x"]
    corps = [l for l in lignes[debut:] if l["x"] >= gauche - 2]
    for _ in range(2):
        ecarts = ecarts_de(corps)
        if not ecarts:
            break
        interligne = mode(ecarts, 1)
        paragraphe = mesurer_paragraphe(ecarts, interligne)
        coupure = next((n for n, e in enumerate(ecarts) if e > 3 * paragraphe), None)
        if coupure is None:
            break
        corps = corps[:coupure + 1]
    segments = [s for l in corps for s in l["segments"]]
    taille = mode([s["taille"] for s in segments for _ in s["texte"]], 2)
    tc = mode([s["tc"] for s in segments if round(s["taille"], 2) == taille], 2)
    ecarts = ecarts_de(corps)
    interligne = mode(ecarts, 1) if ecarts else taille * 1.2
    droite = max(l["droite"] for l in corps)
    if droite - gauche < 0.4 * largeur:
        droite = largeur - gauche
    avant = lignes[:debut]
    entreprise = next((l for l in avant if compact(l["texte"]) == "ENTREPRISE"), None)
    adresse = next((l for l in avant if compact(l["texte"]).startswith("ADRESSE")), None)
    bloc = [l for l in (entreprise, adresse) if l is not None]
    haut = min(l["y"] for l in bloc) - 0.5 if bloc else salutation["y"] + 8 * taille
    if any(salutation["y"] < l["y"] < haut and l["x"] >= gauche - 2 and all(l is not b for b in bloc) for l in avant):
        return None
    return {
        "salutation": salutation, "corps": corps, "gauche": gauche, "droite": droite, "taille": taille, "tc": tc,
        "interligne": interligne, "paragraphe": mesurer_paragraphe(ecarts, interligne),
        "limite": corps[-1]["y"] + 0.75 * interligne, "entreprise": entreprise, "adresse": adresse,
    }


def blocs_de_lettre(texte: str) -> list[tuple[str, list[str] | str]] | None:
    lignes = [l.strip() for l in texte.replace("\r\n", "\n").replace("\t", " ").split("\n")]
    debut = next((n for n, l in enumerate(lignes) if est_salutation(l)), None)
    if debut is None:
        return None
    blocs = [("gras", lignes[debut])]
    groupe = []
    for l in lignes[debut + 1:] + [""]:
        if l:
            groupe.append(l)
        elif groupe:
            if len(groupe) > 1 and all(len(g) <= 45 for g in groupe):
                blocs.append(("lignes", groupe))
            else:
                blocs.append(("paragraphe", " ".join(groupe)))
            groupe = []
    return blocs


def dessiner_ligne_unique(pdf: FPDF, hauteur_page: float, ligne_origine: dict, texte: str, style: str, largeur_max: float) -> bool:
    taille, tc = ligne_origine["segments"][0]["taille"], ligne_origine["segments"][0]["tc"]
    pdf.set_font("Helvetica", style, taille)
    pdf.set_char_spacing(tc)
    largeur = pdf.get_string_width(texte)
    if largeur > largeur_max:
        taille, tc = taille * largeur_max / largeur, tc * largeur_max / largeur
        if taille < 6:
            return False
        pdf.set_font("Helvetica", style, taille)
        pdf.set_char_spacing(tc)
    pdf.set_xy(ligne_origine["x"], hauteur_page - ligne_origine["y"] - 0.9 * taille)
    pdf.cell(0, 1.2 * taille, texte)
    return True


def superposition(largeur: float, hauteur: float, g: dict, blocs: list, entreprise: str, lieu: str, taille: float) -> bytes | None:
    pdf = FPDF(unit="pt", format=(largeur, hauteur))
    pdf.core_fonts_encoding = "cp1252"
    pdf.set_margins(g["gauche"], 0, largeur - g["droite"])
    pdf.c_margin = 0
    pdf.set_auto_page_break(False)
    pdf.add_page()
    pdf.set_text_color(0, 0, 0)
    echelle = taille / g["taille"]
    pas = g["interligne"] * echelle
    ecart = (g["paragraphe"] - g["interligne"]) * echelle
    for cle, texte, style in (("entreprise", entreprise.upper(), "B"), ("adresse", lieu.upper(), "")):
        if g[cle] is not None and texte.strip():
            if not dessiner_ligne_unique(pdf, hauteur, g[cle], compatible(texte), style, largeur - g[cle]["x"] - g["gauche"]):
                return None
    pdf.set_char_spacing(g["tc"] * echelle)
    pdf.set_y(hauteur - g["salutation"]["y"] - 0.5 * pas - 0.3 * taille)
    for genre, contenu in blocs:
        pdf.set_font("Helvetica", "B" if genre == "gras" else "", taille)
        if genre == "lignes":
            for l in contenu:
                ligne_texte(pdf, pas, l, "L")
        else:
            ligne_texte(pdf, pas, contenu, "J")
        pdf.ln(ecart)
    dernier = pdf.get_y() - ecart - 0.5 * pas + 0.3 * taille
    if hauteur - dernier < g["limite"]:
        return None
    return bytes(pdf.output())


def ligne_texte(pdf: FPDF, pas: float, texte: str, alignement: str) -> None:
    pdf.multi_cell(0, pas, compatible(texte), align=alignement, new_x="LMARGIN", new_y="NEXT")


def mots(texte: str) -> list[str]:
    return re.findall(r"\w+", sans_accents(texte).lower())


def retirer_operations(flux, indices: set) -> None:
    flux.operations = [op for i, op in enumerate(flux.operations) if i not in indices]


def pdf_sur_modele(texte: str, modele: bytes, entreprise: str, lieu: str) -> bytes | None:
    lecteur = PdfReader(io.BytesIO(modele))
    if lecteur.is_encrypted or not lecteur.pages:
        return None
    ecrivain = PdfWriter()
    ecrivain.add_page(lecteur.pages[0])
    page = ecrivain.pages[0]
    largeur, hauteur = float(page.mediabox.width), float(page.mediabox.height)
    if page.get("/Rotate", 0) % 360 or abs(float(page.mediabox.left)) > 0.01 or abs(float(page.mediabox.bottom)) > 0.01:
        return None
    blocs = blocs_de_lettre(texte)
    brut = page.get_contents()
    if blocs is None or brut is None:
        return None
    contenu = ContentStream(brut, ecrivain, "bytes")
    segments, formes = [], {}
    parcourir(contenu, page["/Resources"].get_object(), IDENTITE, ecrivain, segments, formes, nouveau_suivi())
    lignes = regrouper_lignes(segments)
    gabarit = mesurer_gabarit(lignes, largeur)
    if gabarit is None:
        return None
    taille = gabarit["taille"]
    resultat = None
    while resultat is None and taille >= min(TAILLE_MIN, gabarit["taille"]):
        resultat = superposition(largeur, hauteur, gabarit, blocs, entreprise, lieu, taille)
        taille -= 0.25
    if resultat is None:
        return None
    retirer = {}
    cibles = list(gabarit["corps"])
    cibles += [gabarit[c] for c in ("entreprise", "adresse") if gabarit[c] is not None]
    retires = [s for l in cibles for s in l["segments"]]
    for s in retires:
        retirer.setdefault(id(s["flux"]), set()).add(s["i"])
    for flux in [contenu] + [f for _, f in formes.values()]:
        if id(flux) in retirer:
            retirer_operations(flux, retirer[id(flux)])
    for objet, flux in formes.values():
        if id(flux) in retirer:
            objet.set_data(flux.get_data())
    page.replace_contents(contenu)
    tampon = io.BytesIO()
    ecrivain.write(tampon)
    restant = " " + " ".join(mots(normaliser_espacement(PdfReader(tampon).pages[0].extract_text()))) + " "
    for l in cibles:
        m = mots(l["texte"])
        if any(" " + " ".join(m[k:k + 6]) + " " in restant for k in range(len(m) - 5)):
            return None
    page.merge_page(PdfReader(io.BytesIO(resultat)).pages[0])
    sortie = io.BytesIO()
    ecrivain.write(sortie)
    return sortie.getvalue()


def pdf_lettre(texte: str, modele: bytes | None = None, entreprise: str = "", lieu: str = "") -> bytes:
    if modele:
        try:
            resultat = pdf_sur_modele(texte, modele, entreprise, lieu)
        except Exception as e:
            journal.warning("Lettre sur le modèle PDF impossible (%s), repli sur le PDF simple", type(e).__name__)
        else:
            if resultat is not None:
                return resultat
            journal.warning("Modèle PDF non exploitable ou texte trop long, repli sur le PDF simple")
    return pdf_lettre_simple(texte)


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
