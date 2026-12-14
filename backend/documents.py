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


def couleur_rgb(valeurs: list[float]) -> tuple:
    if len(valeurs) == 1:
        return (valeurs[0],) * 3
    if len(valeurs) == 4:
        c, m, j, k = valeurs
        return ((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - j) * (1 - k))
    return tuple(valeurs)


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

    def est_gras(nom):
        cle = (id(ressources), nom, "gras")
        if cle not in suivi["polices"]:
            try:
                base = str(ressources["/Font"][nom].get_object().get("/BaseFont", "")).lower()
            except Exception:
                base = ""
            suivi["polices"][cle] = any(mot in base for mot in ("bold", "black", "heavy"))
        return suivi["polices"][cle]

    etat = {"nom": None, "fs": 0.0, "tc": 0.0, "tw": 0.0, "tz": 1.0, "tl": 0.0, "gras": False, "couleur": (0.0, 0.0, 0.0)}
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
                etat["gras"] = est_gras(operandes[0])
            elif operateur in (b"rg", b"g", b"k", b"sc", b"scn"):
                valeurs = [float(v) for v in operandes if isinstance(v, (int, float))]
                if len(valeurs) == len(operandes) and len(valeurs) in (1, 3, 4):
                    etat["couleur"] = couleur_rgb(valeurs)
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
                        "couleur": etat["couleur"], "gras": etat["gras"],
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


def dominant(segments: list[dict], cle: str):
    compte = Counter()
    for s in segments:
        compte[s[cle]] += len(s["texte"].strip())
    return max(compte, key=compte.get)


def fabriquer_ligne(y: float, segments: list[dict]) -> dict:
    segments = sorted(segments, key=lambda s: s["x"])
    return {
        "y": y, "segments": segments, "x": segments[0]["x"], "droite": max(s["droite"] for s in segments),
        "texte": texte_de_ligne(segments), "taille": dominant(segments, "taille"),
        "couleur": dominant(segments, "couleur"), "gras": dominant(segments, "gras"),
    }


def regrouper_lignes(segments: list[dict]) -> list[dict]:
    groupes = []
    for s in sorted(segments, key=lambda s: (-s["y"], s["x"])):
        if groupes and abs(groupes[-1][0] - s["y"]) <= 0.3 * s["taille"]:
            groupes[-1][1].append(s)
        else:
            groupes.append((s["y"], [s]))
    return [fabriquer_ligne(y, segs) for y, segs in groupes]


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


PAGES_CV_MAX = 3
REDUCTION_CV_MIN = 0.7


def espaces_simples(texte: str) -> str:
    return re.sub(r"\s+", " ", texte).strip()


def lignes_de_colonnes(segments: list[dict]) -> list[dict]:
    lignes = []
    for ligne_brute in regrouper_lignes(segments):
        morceaux = [[ligne_brute["segments"][0]]]
        for a, b in zip(ligne_brute["segments"], ligne_brute["segments"][1:]):
            if b["x"] - a["droite"] > 2 * max(a["taille"], b["taille"]):
                morceaux.append([b])
            else:
                morceaux[-1].append(b)
        lignes += [fabriquer_ligne(ligne_brute["y"], m) for m in morceaux]
    return lignes


def meme_couleur(a: tuple, b: tuple) -> bool:
    return all(abs(x - y) <= 0.02 for x, y in zip(a, b))


def compatible_avec(bloc: dict, l: dict) -> bool:
    derniere = bloc["lignes"][-1]
    ecart = derniere["y"] - l["y"]
    if ecart < 0.6 * l["taille"] or abs(l["taille"] - bloc["taille"]) > 0.3 or not meme_couleur(l["couleur"], bloc["couleur"]) or l["gras"] != bloc["lignes"][0]["gras"]:
        return False
    if not (
        abs(l["x"] - derniere["x"]) <= 2
        or abs((l["x"] + l["droite"]) - (derniere["x"] + derniere["droite"])) <= 4
        or abs(l["droite"] - derniere["droite"]) <= 2
    ):
        return False
    if len(bloc["lignes"]) >= 2:
        return abs(ecart - bloc["interligne"]) <= 0.15 * bloc["interligne"]
    return ecart <= 2.2 * l["taille"]


def alignement_du_bloc(lignes: list[dict]) -> str:
    if len(lignes) < 2:
        return "L"
    if all(abs(l["x"] - lignes[0]["x"]) <= 2 for l in lignes):
        droite = max(l["droite"] for l in lignes)
        if len(lignes) >= 3 and all(abs(l["droite"] - droite) <= 1.5 for l in lignes[:-1]):
            return "J"
        return "L"
    if all(abs((l["x"] + l["droite"]) - (lignes[0]["x"] + lignes[0]["droite"])) <= 4 for l in lignes):
        return "C"
    if all(abs(l["droite"] - lignes[0]["droite"]) <= 2 for l in lignes):
        return "R"
    return "L"


def construire_blocs(lignes: list[dict], page: int) -> list[dict]:
    blocs = []
    for l in sorted(lignes, key=lambda l: (-l["y"], l["x"])):
        candidats = [(b["lignes"][-1]["y"] - l["y"], n) for n, b in enumerate(blocs) if compatible_avec(b, l)]
        if candidats:
            ecart, n = min(candidats)
            blocs[n]["lignes"].append(l)
            if len(blocs[n]["lignes"]) == 2:
                blocs[n]["interligne"] = ecart
        else:
            blocs.append({"lignes": [l], "taille": l["taille"], "couleur": l["couleur"], "interligne": 1.2 * l["taille"], "page": page})
    for b in blocs:
        lignes_b = b["lignes"]
        segments = [s for l in lignes_b for s in l["segments"]]
        b.update(
            texte=texte_du_bloc(lignes_b), x=min(l["x"] for l in lignes_b), y=lignes_b[0]["y"],
            largeur=max(l["droite"] for l in lignes_b) - min(l["x"] for l in lignes_b),
            gras=dominant(segments, "gras"), alignement=alignement_du_bloc(lignes_b),
            tc=mode([s["tc"] for s in segments], 2),
        )
    return blocs


def texte_du_bloc(lignes: list[dict]) -> str:
    return espaces_simples(normaliser_espacement(" ".join(l["texte"] for l in lignes)))


def analyser_cv(modele: bytes) -> dict | None:
    lecteur = PdfReader(io.BytesIO(modele))
    if lecteur.is_encrypted or not 1 <= len(lecteur.pages) <= PAGES_CV_MAX:
        return None
    ecrivain = PdfWriter()
    for page in lecteur.pages:
        ecrivain.add_page(page)
    suivi = nouveau_suivi()
    pages, blocs, formes_vues = [], [], set()
    for numero, page in enumerate(ecrivain.pages):
        if page.get("/Rotate", 0) % 360 or abs(float(page.mediabox.left)) > 0.01 or abs(float(page.mediabox.bottom)) > 0.01:
            return None
        segments, formes, contenu = [], {}, None
        brut = page.get_contents()
        if brut is not None:
            contenu = ContentStream(brut, ecrivain, "bytes")
            ressources = page.get("/Resources")
            parcourir(contenu, ressources.get_object() if ressources is not None else {}, IDENTITE, ecrivain, segments, formes, suivi)
        if formes_vues & set(formes):
            return None
        formes_vues |= set(formes)
        lignes = lignes_de_colonnes(segments)
        pages.append({
            "page": page, "contenu": contenu, "formes": formes, "lignes": lignes,
            "largeur": float(page.mediabox.width), "hauteur": float(page.mediabox.height),
        })
        blocs += construire_blocs(lignes, numero)
    if len(blocs) < 2:
        return None
    for numero in range(len(pages)):
        xs = sorted({round(b["x"], 1) for b in blocs if b["page"] == numero})
        colonnes, courante = {}, 0
        for precedent, x in zip([None] + xs, xs):
            if precedent is not None and x - precedent > 30:
                courante += 1
            colonnes[x] = courante
        for b in blocs:
            if b["page"] == numero:
                b["colonne"] = colonnes[round(b["x"], 1)]
    blocs.sort(key=lambda b: (b["page"], b["colonne"], -round(b["y"], 1), b["x"]))
    for n, b in enumerate(blocs, 1):
        b["id"] = f"B{n}"
    return {"ecrivain": ecrivain, "pages": pages, "blocs": blocs}


def textes_des_blocs(modele: bytes) -> list[str] | None:
    try:
        analyse = analyser_cv(modele)
    except Exception as e:
        journal.warning("Détection des blocs du CV impossible (%s)", type(e).__name__)
        return None
    return [b["texte"] for b in analyse["blocs"]] if analyse else None


def ligne_possible_sous(bloc: dict, lignes_page: list[dict]) -> bool:
    derniere = bloc["lignes"][-1]["y"]
    nouvelle = derniere - bloc["interligne"]
    if nouvelle < 10 + 0.3 * bloc["taille"]:
        return False
    for l in lignes_page:
        if any(l is b for b in bloc["lignes"]) or l["y"] >= derniere - 0.1:
            continue
        if l["x"] < bloc["x"] + bloc["largeur"] and l["droite"] > bloc["x"] and l["y"] + 0.8 * l["taille"] > nouvelle - 0.25 * bloc["taille"]:
            return False
    return True


def regler_police(pdf: FPDF, bloc: dict, taille: float) -> None:
    pdf.set_font("Helvetica", "B" if bloc["gras"] else "", taille)
    pdf.set_char_spacing(bloc["tc"] * taille / bloc["taille"])


def lignes_ecrites(pdf: FPDF, bloc: dict, texte: str, taille: float) -> list[str]:
    regler_police(pdf, bloc, taille)
    if not texte.strip():
        return []
    pas = bloc["interligne"] * taille / bloc["taille"]
    return pdf.multi_cell(bloc["largeur"], pas, compatible(texte), align=bloc["alignement"], dry_run=True, output="LINES")


def taille_du_bloc(pdf: FPDF, bloc: dict, texte: str, lignes_page: list[dict]) -> float | None:
    autorisees = len(bloc["lignes"]) + (1 if ligne_possible_sous(bloc, lignes_page) else 0)
    taille = bloc["taille"]
    while taille >= REDUCTION_CV_MIN * bloc["taille"] - 0.01:
        if len(lignes_ecrites(pdf, bloc, texte, taille)) <= autorisees:
            return taille
        taille -= 0.25
    return None


def dessiner_bloc(pdf: FPDF, hauteur: float, bloc: dict, texte: str, taille: float) -> None:
    if not texte.strip():
        return
    regler_police(pdf, bloc, taille)
    pas = bloc["interligne"] * taille / bloc["taille"]
    r, g, b = (round(max(0.0, min(1.0, v)) * 255) for v in bloc["couleur"])
    pdf.set_text_color(r, g, b)
    pdf.set_xy(bloc["x"], hauteur - bloc["y"] - 0.5 * pas - 0.3 * taille)
    pdf.multi_cell(bloc["largeur"], pas, compatible(texte), align=bloc["alignement"], new_x="LEFT", new_y="NEXT")


def texte_normalise(lecteur: PdfReader) -> str:
    return " " + " ".join(mots(normaliser_espacement("\n".join(p.extract_text() or "" for p in lecteur.pages)))) + " "


def cv_sur_modele(modele: bytes, lignes_cv: list[str]) -> tuple[bytes, list[str]] | None:
    analyse = analyser_cv(modele)
    if analyse is None or len(lignes_cv) != len(analyse["blocs"]):
        return None
    blocs, pages, ecrivain = analyse["blocs"], analyse["pages"], analyse["ecrivain"]
    effectives = [b["texte"] for b in blocs]
    mesure = FPDF(unit="pt", format="A4")
    mesure.core_fonts_encoding = "cp1252"
    mesure.add_page()
    mesure.c_margin = 0
    mesure.set_auto_page_break(False)
    retenus = []
    for n, (b, nouveau) in enumerate(zip(blocs, lignes_cv)):
        nouveau = espaces_simples(nouveau)
        if nouveau == b["texte"]:
            continue
        try:
            taille = taille_du_bloc(mesure, b, nouveau, pages[b["page"]]["lignes"])
            if taille is not None:
                dessiner_bloc(mesure, pages[b["page"]]["hauteur"], b, nouveau, taille)
        except Exception:
            taille = None
        if taille is not None:
            retenus.append((b, nouveau, taille))
            effectives[n] = nouveau
    if not retenus:
        return modele, effectives
    retirer = {}
    for b, _, _ in retenus:
        for l in b["lignes"]:
            for s in l["segments"]:
                retirer.setdefault(id(s["flux"]), set()).add(s["i"])
    pages_touchees = {b["page"] for b, _, _ in retenus}
    for numero in pages_touchees:
        p = pages[numero]
        for flux in [p["contenu"]] + [f for _, f in p["formes"].values()]:
            if id(flux) in retirer:
                retirer_operations(flux, retirer[id(flux)])
        for objet, flux in p["formes"].values():
            if id(flux) in retirer:
                objet.set_data(flux.get_data())
        p["page"].replace_contents(p["contenu"])
    tampon = io.BytesIO()
    ecrivain.write(tampon)
    restant = texte_normalise(PdfReader(tampon))
    avant = texte_normalise(PdfReader(io.BytesIO(modele)))
    lignes_retirees = [mots(l["texte"]) for b, _, _ in retenus for l in b["lignes"]]
    retire = " " + " ".join(" ".join(m) + " " for m in lignes_retirees)
    for m in lignes_retirees:
        if len(m) >= 6:
            if any(" " + " ".join(m[k:k + 6]) + " " in restant for k in range(len(m) - 5)):
                return None
        elif m:
            phrase = " " + " ".join(m) + " "
            if restant.count(phrase) > avant.count(phrase) - retire.count(phrase):
                return None
    surcouche = FPDF(unit="pt", format="A4")
    surcouche.core_fonts_encoding = "cp1252"
    surcouche.set_auto_page_break(False)
    surcouche.set_margins(0, 0, 0)
    surcouche.c_margin = 0
    for numero, p in enumerate(pages):
        surcouche.add_page(format=(p["largeur"], p["hauteur"]))
        for b, nouveau, taille in retenus:
            if b["page"] == numero:
                dessiner_bloc(surcouche, p["hauteur"], b, nouveau, taille)
    lecteur_surcouche = PdfReader(io.BytesIO(bytes(surcouche.output())))
    for numero in pages_touchees:
        ecrivain.pages[numero].merge_page(lecteur_surcouche.pages[numero])
    sortie = io.BytesIO()
    ecrivain.write(sortie)
    return sortie.getvalue(), effectives


def cv_depuis_blocs(originaux: list[str], brut_cv: str, final: bool) -> str:
    remplacements = {}
    for l in brut_cv.split("\n"):
        trouve = re.match(r"^B(\d+):\s*(.*)$", l.strip())
        if trouve and 1 <= int(trouve[1]) <= len(originaux) and trouve[2].strip():
            remplacements[int(trouve[1])] = espaces_simples(trouve[2])
    if not remplacements and brut_cv.strip() and not any(re.match(r"^B\d+:", l.strip()) for l in brut_cv.split("\n")):
        return brut_cv
    if not remplacements and not final:
        return ""
    return "\n".join(remplacements.get(n, t) for n, t in enumerate(originaux, 1))


def pdf_cv_adapte(texte: str, modele: bytes | None = None) -> bytes:
    if modele:
        try:
            resultat = cv_sur_modele(modele, texte.replace("\r\n", "\n").split("\n"))
        except Exception as e:
            journal.warning("CV sur le modèle PDF impossible (%s), repli sur le PDF simple", type(e).__name__)
        else:
            if resultat is not None:
                return resultat[0]
            journal.warning("Modèle de CV non exploitable, repli sur le PDF simple")
    return pdf_cv(texte)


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
