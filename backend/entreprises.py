import json
import re
import threading
import time
import uuid
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException

import stockage
import taches
from commun import maintenant, nouvelle_offre, sans_coordonnees, trouver, url_connue
from modeles import AnalyserEntreprisesEntree, ChercherEntreprisesEntree, EntrepriseModif, EntreprisesResultat, OffreManuelle

router = APIRouter()

API = "https://recherche-entreprises.api.gouv.fr/search"
PAR_PAGE = 25
PAGES_MAX = 10
PAGES_AVEC_NOUVEAUTES = 3
INTERVALLE = 0.15
MAX_REPONSE = 3_000_000
GARDEES_MAX = 500
SOURCE = "Candidature spontanée"
ANNUAIRE = "https://annuaire-entreprises.data.gouv.fr/entreprise/"
INJOIGNABLE = "L'annuaire des entreprises est injoignable pour le moment : réessaie plus tard"
SANS_EFFECTIF = (None, "", "NN", "00")

SECTEURS = {
    "Informatique et numérique": {
        "62.01Z": "Programmation informatique", "62.02A": "Conseil en systèmes et logiciels informatiques",
        "62.03Z": "Gestion d'installations informatiques", "62.09Z": "Autres activités informatiques",
        "63.11Z": "Traitement de données et hébergement",
    },
    "Finance et comptabilité": {
        "69.20Z": "Comptabilité et conseil fiscal", "64.19Z": "Banque", "66.12Z": "Courtage de valeurs et de marchandises",
    },
    "Commerce et vente": {
        "46.90Z": "Commerce de gros non spécialisé", "46.19B": "Intermédiaire du commerce de gros", "47.91B": "Vente à distance",
    },
    "Marketing et communication": {
        "73.11Z": "Agence de publicité", "73.12Z": "Régie publicitaire de médias", "70.21Z": "Conseil en relations publiques et communication",
        "73.20Z": "Études de marché et sondages",
    },
    "Ressources humaines": {
        "78.10Z": "Agence de placement de main-d'œuvre", "78.20Z": "Travail temporaire", "78.30Z": "Mise à disposition de ressources humaines",
    },
    "Juridique": {"69.10Z": "Activités juridiques"},
    "Ingénierie et industrie": {
        "71.12B": "Ingénierie et études techniques", "28.99B": "Fabrication de machines spécialisées", "30.30Z": "Construction aéronautique et spatiale",
    },
    "BTP et architecture": {
        "71.11Z": "Architecture", "41.20B": "Construction de bâtiments", "42.11Z": "Construction de routes et autoroutes",
    },
    "Énergie et environnement": {
        "35.11Z": "Production d'électricité", "38.21Z": "Traitement et élimination des déchets non dangereux", "39.00Z": "Dépollution et gestion des déchets",
    },
    "Logistique et supply chain": {
        "52.29A": "Messagerie et fret express", "49.41A": "Transport routier de fret interurbain", "52.10B": "Entreposage et stockage",
    },
    "Achats": {
        "46.19B": "Intermédiaire du commerce de gros", "46.90Z": "Commerce de gros non spécialisé", "70.22Z": "Conseil pour les affaires et la gestion",
    },
    "Immobilier": {
        "68.31Z": "Agence immobilière", "68.20A": "Location de logements", "68.32A": "Administration d'immeubles",
    },
    "Santé et social": {
        "86.10Z": "Activités hospitalières", "86.90F": "Activités de santé humaine", "87.10A": "Hébergement médicalisé pour personnes âgées",
        "88.10A": "Aide à domicile",
    },
    "Design et création": {
        "74.10Z": "Activités spécialisées de design", "90.03A": "Création artistique", "74.20Z": "Activités photographiques",
    },
    "Audiovisuel et médias": {
        "59.11A": "Production de films télévisuels", "59.11B": "Production de films institutionnels et publicitaires",
        "60.20A": "Édition de chaînes généralistes", "58.13Z": "Édition de journaux",
    },
    "Hôtellerie restauration et tourisme": {
        "55.10Z": "Hôtels et hébergement similaire", "56.10A": "Restauration traditionnelle", "79.11Z": "Agence de voyages",
        "79.12Z": "Voyagiste",
    },
    "Éducation et formation": {
        "85.59A": "Formation continue d'adultes", "85.59B": "Autres enseignements",
    },
    "Sciences et recherche": {
        "72.19Z": "Recherche-développement en sciences physiques et naturelles", "72.11Z": "Recherche-développement en biotechnologie",
        "71.20B": "Analyses, essais et inspections techniques",
    },
    "Agriculture et agroalimentaire": {
        "01.11Z": "Culture de céréales", "10.89Z": "Fabrication de produits alimentaires", "10.13A": "Préparation industrielle de produits à base de viande",
    },
}

TAILLES = {
    "1-9": ("1 à 9 salariés", ("01", "02", "03")),
    "10-49": ("10 à 49 salariés", ("11", "12")),
    "50-249": ("50 à 249 salariés", ("21", "22", "31")),
    "250+": ("250 salariés et plus", ("32", "41", "42", "51", "52", "53")),
}

EFFECTIFS = {
    "01": "1 à 2 salariés", "02": "3 à 5 salariés", "03": "6 à 9 salariés", "11": "10 à 19 salariés", "12": "20 à 49 salariés",
    "21": "50 à 99 salariés", "22": "100 à 199 salariés", "31": "200 à 249 salariés", "32": "250 à 499 salariés",
    "41": "500 à 999 salariés", "42": "1 000 à 1 999 salariés", "51": "2 000 à 4 999 salariés", "52": "5 000 à 9 999 salariés",
    "53": "10 000 salariés et plus",
}

verrou_appels = threading.Lock()
dernier_appel = [0.0]


def appeler(parametres: dict) -> dict:
    with verrou_appels:
        attente = dernier_appel[0] + INTERVALLE - time.monotonic()
        if attente > 0:
            time.sleep(attente)
        dernier_appel[0] = time.monotonic()
    requete = Request(f"{API}?{urlencode(parametres)}", headers={"Accept": "application/json", "User-Agent": "work-tracking"})
    try:
        with urlopen(requete, timeout=10) as reponse:
            donnees = json.loads(reponse.read(MAX_REPONSE))
    except (URLError, OSError, ValueError):
        raise HTTPException(status_code=502, detail=INJOIGNABLE)
    if not isinstance(donnees, dict):
        raise HTTPException(status_code=502, detail=INJOIGNABLE)
    return donnees


def lisible(valeur) -> str:
    valeur = " ".join(str(valeur or "").split())
    return valeur.title() if valeur.isupper() else valeur


def en_entreprise(brut: dict, secteur: str, taille_demandee: bool) -> dict | None:
    siren = str(brut.get("siren") or "")
    effectif = brut.get("tranche_effectif_salarie")
    if not siren or (brut.get("nature_juridique") == "1000" and effectif in SANS_EFFECTIF and not taille_demandee):
        return None
    locaux = brut.get("matching_etablissements") or []
    local = locaux[0] if locaux else brut.get("siege") or {}
    ville = lisible(local.get("libelle_commune"))
    code_postal = str(local.get("code_postal") or "")
    adresse = " ".join(str(local.get("adresse") or "").split())
    adresse = lisible(re.sub(rf"\s*{re.escape(code_postal)}\s+{re.escape(str(local.get('libelle_commune') or ''))}$", "", adresse, flags=re.I))
    enseigne = local.get("nom_commercial") or ((local.get("liste_enseignes") or [None])[0])
    nom = lisible(enseigne) or lisible(re.sub(r"\s*\([^()]*\)\s*$", "", brut.get("nom_complet") or "")) or lisible(brut.get("nom_raison_sociale"))
    if not nom:
        return None
    code = local.get("activite_principale") or brut.get("activite_principale")
    return {
        "id": uuid.uuid4().hex, "siren": siren, "nom": nom[:200],
        "activite": SECTEURS[secteur].get(code) or SECTEURS[secteur].get(brut.get("activite_principale")) or secteur,
        "effectif": EFFECTIFS.get(effectif, ""), "adresse": adresse[:300], "ville": ville[:100], "code_postal": code_postal[:10],
        "secteur": secteur, "statut": "proposee", "site": "", "email": "", "pertinence": None, "pourquoi": "",
        "analysee_le": None, "offre_id": None, "trouvee_le": maintenant(),
    }


def elaguer(liste: list) -> None:
    excedent = len(liste) - GARDEES_MAX
    if excedent <= 0:
        return
    ordre = {"ecartee": 0, "proposee": 1, "retenue": 2}
    for ancienne in sorted(liste, key=lambda e: (ordre[e["statut"]], e["trouvee_le"]))[:excedent]:
        liste.remove(ancienne)


@router.get("/api/entreprises/options")
def options_entreprises():
    return {
        "secteurs": [{"cle": nom, "nom": nom} for nom in SECTEURS],
        "tailles": [{"cle": cle, "nom": nom} for cle, (nom, _) in TAILLES.items()],
    }


@router.get("/api/entreprises")
def lister_entreprises():
    return sorted(
        stockage.lire("entreprises.json"),
        key=lambda e: (e["pertinence"] is None, -(e["pertinence"] or 0), e["nom"].lower()),
    )


@router.post("/api/entreprises/chercher")
def chercher_entreprises(entree: ChercherEntreprisesEntree):
    if entree.secteur not in SECTEURS:
        raise HTTPException(status_code=422, detail="Secteur inconnu")
    parametres = {
        "activite_principale": ",".join(SECTEURS[entree.secteur]),
        "etat_administratif": "A",
        "per_page": PAR_PAGE,
        "limite_matching_etablissements": 1,
        "code_postal" if len(entree.lieu) == 5 else "departement": entree.lieu,
    }
    if entree.tailles:
        parametres["tranche_effectif_salarie"] = ",".join(c for t in entree.tailles for c in TAILLES[t][1])
    connus = {e["siren"] for e in stockage.lire("entreprises.json")}
    trouvees: list = []
    total = 0
    pages_utiles = 0
    for page in range(1, PAGES_MAX + 1):
        donnees = appeler({**parametres, "page": page})
        total = donnees.get("total_results") if isinstance(donnees.get("total_results"), int) else total
        resultats = [r for r in donnees.get("results") or [] if isinstance(r, dict)]
        nouvelles = []
        for brut in resultats:
            entreprise = en_entreprise(brut, entree.secteur, bool(entree.tailles))
            if entreprise and entreprise["siren"] not in connus:
                connus.add(entreprise["siren"])
                nouvelles.append(entreprise)
        trouvees += nouvelles
        pages_utiles += bool(nouvelles)
        if len(resultats) < PAR_PAGE or pages_utiles >= PAGES_AVEC_NOUVEAUTES:
            break

    def action(liste):
        presents = {e["siren"] for e in liste}
        ajoutees = [e for e in trouvees if e["siren"] not in presents]
        liste.extend(ajoutees)
        elaguer(liste)
        return len(ajoutees)

    return {"ajoutees": stockage.modifier("entreprises.json", action), "total": total}


@router.post("/api/entreprises/analyser", status_code=202)
def analyser_entreprises(entree: AnalyserEntreprisesEntree):
    existantes = {e["id"] for e in stockage.lire("entreprises.json")}
    ids = [i for i in dict.fromkeys(entree.ids) if i in existantes]
    if not ids:
        raise HTTPException(status_code=404, detail="Entreprise introuvable")
    return taches.demander("entreprises", "", {"ids": ids})


@router.patch("/api/entreprises/{identifiant}")
def modifier_entreprise(identifiant: str, entree: EntrepriseModif):
    def action(liste):
        entreprise = trouver(liste, identifiant, "Entreprise introuvable")
        entreprise.update(entree.model_dump(exclude_none=True))
        return entreprise

    return stockage.modifier("entreprises.json", action)


def description_offre(entreprise: dict) -> str:
    lieu = entreprise["ville"] + (f" ({entreprise['code_postal']})" if entreprise["code_postal"] else "")
    morceaux = [f"{entreprise['nom']} : {entreprise['activite'].rstrip('.')}."]
    if lieu:
        morceaux.append(f"Établissement : {lieu}.")
    if entreprise["effectif"]:
        morceaux.append(f"Taille : {entreprise['effectif']}.")
    if entreprise["pourquoi"]:
        morceaux.append(entreprise["pourquoi"])
    return " ".join(morceaux)


@router.post("/api/entreprises/{identifiant}/retenir")
def retenir_entreprise(identifiant: str):
    entreprise = trouver(stockage.lire("entreprises.json"), identifiant, "Entreprise introuvable")
    if entreprise["statut"] == "retenue":
        raise HTTPException(status_code=409, detail="Entreprise déjà retenue")
    recherche = stockage.lire("recherche.json")
    domaine = next((d.strip() for d in re.split(r"[,;\n]", recherche["domaine"]) if d.strip()), entreprise["secteur"])
    type_ = "alternance" if recherche["type"] == "alternance" else "stage"
    offre = OffreManuelle(
        url=entreprise["site"] or ANNUAIRE + entreprise["siren"],
        titre=f"{type_.capitalize()} {domaine}"[:300],
        entreprise=entreprise["nom"],
        lieu=entreprise["ville"],
        type=type_,
        description=description_offre(entreprise)[:5000],
        source=SOURCE,
        email=entreprise["email"],
    )

    def creer(offres):
        if url_connue(offres, offre.url):
            raise HTTPException(status_code=409, detail="Une offre avec cette adresse existe déjà")
        nouvelle = nouvelle_offre(offre, "enregistree", spontanee=True)
        offres.append(nouvelle)
        return nouvelle["id"]

    offre_id = stockage.modifier("offres.json", creer)

    def marquer(liste):
        courante = trouver(liste, identifiant, "Entreprise introuvable")
        courante.update(statut="retenue", offre_id=offre_id)

    stockage.modifier("entreprises.json", marquer)
    return {"offre_id": offre_id}


def contexte(tache: dict) -> dict:
    recherche = stockage.lire("recherche.json")
    ids = set(tache["params"].get("ids") or [])
    entreprises = [
        {k: e[k] for k in ("id", "nom", "siren", "ville", "activite", "effectif")}
        for e in stockage.lire("entreprises.json") if e["id"] in ids
    ]
    if not entreprises:
        raise HTTPException(status_code=404, detail="Entreprises introuvables")
    profil = stockage.lire("profil.json")
    return {
        "recherche": {c: recherche[c] for c in ("domaine", "type", "lieux", "mots_cles")},
        "cv": sans_coordonnees(profil["cv_modele"], profil["nom"]),
        "entreprises": entreprises,
    }


def domaine_de(valeur: str) -> str:
    try:
        hote = (urlsplit(valeur if "//" in valeur else f"//{valeur}").hostname or "").lower()
    except ValueError:
        return ""
    return hote.removeprefix("www.")


def email_du_site(email: str, site: str) -> str:
    adresse, hote = domaine_de(email.rpartition("@")[2]), domaine_de(site)
    if not email or not adresse or not hote:
        return ""
    return email if adresse == hote or adresse.endswith(f".{hote}") or hote.endswith(f".{adresse}") else ""


def appliquer(tache: dict, resultat: EntreprisesResultat) -> dict:
    analyses = {a.id: a for a in resultat.entreprises}
    instant = maintenant()

    def action(liste):
        n = 0
        for entreprise in liste:
            analyse = analyses.get(entreprise["id"])
            if analyse is None:
                continue
            site = entreprise["site"] or analyse.site
            entreprise.update(
                site=site, email=entreprise["email"] or email_du_site(analyse.email, site),
                pertinence=analyse.pertinence, pourquoi=analyse.pourquoi, analysee_le=instant,
            )
            n += 1
        return n

    return {"analysees": stockage.modifier("entreprises.json", action)}


taches.declarer("entreprises", contexte, EntreprisesResultat, appliquer)
