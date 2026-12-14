import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, wait
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

from fastapi import HTTPException

API = "https://api.github.com"
PSEUDO = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
MAX_DEPOTS = 15
BUDGET = 40
TRAVAILLEURS = 5
MESSAGE_INVALIDE = "Compte GitHub invalide : donne un pseudo ou une URL https://github.com/pseudo"
MAX_TOTAL = 8000
MAX_EXTRAIT = 400
BLOCS_CODE = re.compile(r"```.*?(?:```|\Z)|~~~.*?(?:~~~|\Z)", re.DOTALL)
COMMENTAIRES = re.compile(r"<!--.*?-->", re.DOTALL)
IMAGES = re.compile(r"!\[[^\]]*\]\([^)]*\)")
BALISES = re.compile(r"</?[A-Za-z][^>]*>")
LIENS = re.compile(r"\[([^\]]*)\]\([^)]*\)")
TITRES = re.compile(r"^\s{0,3}#{1,6}\s.*$|^\s*(?:=+|-+)\s*$", re.MULTILINE)


def extraire_pseudo(valeur: str) -> str:
    valeur = valeur.strip()
    if "/" in valeur or ":" in valeur:
        try:
            morceaux = urlsplit(valeur)
            hote = morceaux.hostname
        except ValueError:
            raise ValueError
        if morceaux.scheme.lower() != "https" or hote not in ("github.com", "www.github.com"):
            raise ValueError
        valeur = morceaux.path.strip("/").split("/")[0]
    if not PSEUDO.match(valeur):
        raise ValueError
    return valeur


def appeler(chemin: str, accept: str = "application/vnd.github+json") -> bytes:
    requete = Request(API + chemin, headers={"Accept": accept, "User-Agent": "work-tracking"})
    try:
        with urlopen(requete, timeout=10) as reponse:
            return reponse.read(3_000_000)
    except HTTPError as e:
        if e.code == 404:
            raise HTTPException(status_code=404, detail="Compte GitHub introuvable")
        if e.code in (403, 429):
            raise HTTPException(status_code=502, detail="GitHub limite les requêtes : réessaie dans une heure")
        raise HTTPException(status_code=502, detail="GitHub est injoignable pour le moment : réessaie plus tard")
    except (URLError, OSError):
        raise HTTPException(status_code=502, detail="GitHub est injoignable pour le moment : réessaie plus tard")


def extrait_readme(brut: str) -> str:
    brut = COMMENTAIRES.sub("", BLOCS_CODE.sub("", brut))
    brut = TITRES.sub("", IMAGES.sub("", brut))
    brut = LIENS.sub(r"\1", BALISES.sub("", brut))
    for paragraphe in re.split(r"\n\s*\n", brut):
        ligne = " ".join(paragraphe.split())
        if len(re.findall(r"[^\W\d_]", ligne)) >= 20:
            return couper(ligne, MAX_EXTRAIT)
    return ""


def couper(texte: str, maximum: int) -> str:
    if len(texte) <= maximum:
        return texte
    return texte[: maximum - 1].rsplit(" ", 1)[0].rstrip(" ,;:.-") + "…"


def lire_readme(nom_complet: str) -> str:
    try:
        brut = appeler(f"/repos/{quote(nom_complet, safe='/')}/readme", "application/vnd.github.raw")
    except HTTPException:
        return ""
    return extrait_readme(brut.decode("utf-8", errors="replace"))


def formater(depot: dict, extrait: str) -> str:
    description = " ".join((depot.get("description") or "").split())
    langage = f" ({depot['language']})" if depot.get("language") else ""
    lignes = [f"- {depot['name']}{langage} : {description or extrait}".rstrip(" :")]
    sujets = [s for s in depot.get("topics") or [] if isinstance(s, str)]
    if sujets:
        lignes.append("  Sujets : " + ", ".join(sujets))
    if description and extrait and extrait.lower() not in description.lower() and description.lower() not in extrait.lower():
        lignes.append(f"  Détail : {extrait}")
    return "\n".join(lignes)


def projets_depuis(pseudo: str) -> dict:
    debut = time.monotonic()
    try:
        depots = json.loads(appeler(f"/users/{pseudo}/repos?type=owner&sort=pushed&per_page=100"))
    except ValueError:
        raise HTTPException(status_code=502, detail="Réponse GitHub illisible : réessaie plus tard")
    if not isinstance(depots, list):
        raise HTTPException(status_code=502, detail="Réponse GitHub illisible : réessaie plus tard")
    gardes = [d for d in depots if not d.get("fork") and not d.get("archived")][:MAX_DEPOTS]
    extraits = {}
    executeur = ThreadPoolExecutor(max_workers=TRAVAILLEURS)
    try:
        futurs = {d["full_name"]: executeur.submit(lire_readme, d["full_name"]) for d in gardes}
        wait(futurs.values(), timeout=max(0, debut + BUDGET - time.monotonic()))
        for nom, futur in futurs.items():
            if futur.done() and futur.exception() is None:
                extraits[nom] = futur.result()
    finally:
        executeur.shutdown(wait=False, cancel_futures=True)
    blocs: list[str] = []
    taille = 0
    for depot in gardes:
        bloc = formater(depot, extraits.get(depot["full_name"], ""))
        taille += len(bloc) + (2 if blocs else 0)
        if taille > MAX_TOTAL:
            break
        blocs.append(bloc)
    return {"projets": "\n\n".join(blocs), "nombre": len(blocs)}
