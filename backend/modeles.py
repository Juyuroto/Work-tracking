import re
from datetime import date, datetime
from typing import Annotated, Any, Literal, Optional, Union
from urllib.parse import urlsplit, urlunsplit

from github import MESSAGE_INVALIDE, extraire_pseudo
from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, StrictBool, StrictInt, StringConstraints, ValidationError, field_validator
from pydantic_core import PydanticCustomError

TypeOffre = Literal["stage", "alternance"]
Teletravail = Literal["", "non", "partiel", "total"]
Statut = Literal["nouvelle", "enregistree", "postulee", "entretien", "refusee", "acceptee", "ecartee", "reponse"]

EMAIL = re.compile(r"^[^@\s?&#%,;<>]+@[^@\s?&#%,;<>]+\.[^@\s?&#%,;<>]+$")


def texte(maximum: int, vide_ok: bool = True):
    return Annotated[str, StringConstraints(strip_whitespace=True, max_length=maximum, min_length=0 if vide_ok else 1)]


def verifier_url(valeur: str) -> str:
    try:
        morceaux = urlsplit(valeur)
        hote = morceaux.hostname
    except ValueError:
        raise ValueError("URL invalide")
    if morceaux.scheme.lower() not in ("http", "https") or not hote:
        raise ValueError("l'URL doit commencer par http:// ou https:// et contenir un hôte")
    return valeur


def verifier_url_ou_vide(valeur: str) -> str:
    return valeur if valeur == "" else verifier_url(valeur)


def verifier_email(valeur: str) -> str:
    if valeur and not EMAIL.match(valeur):
        raise ValueError("adresse email invalide")
    return valeur


PARAMETRES_SUIVI = re.compile(r"(?:utm_.*|gclid|fbclid|msclkid|mc_cid|mc_eid|_gl)", re.IGNORECASE)


def normaliser_url(url: str) -> str:
    m = urlsplit(url.strip())
    requete = "&".join(p for p in m.query.split("&") if not PARAMETRES_SUIVI.fullmatch(p.partition("=")[0]))
    return urlunsplit((m.scheme.lower(), m.netloc.lower(), m.path.rstrip("/"), requete, ""))


Url = Annotated[texte(2000, False), AfterValidator(verifier_url)]


HOTES_PRIVES = (".local", ".localhost", ".internal", ".lan", ".home", ".home.arpa")


def hote_public(valeur: str) -> bool:
    try:
        if len(valeur) > 2000:
            return False
        hote = (urlsplit(valeur).hostname or "").lower()
    except ValueError:
        return False
    etiquettes = hote.split(".")
    return (
        len(etiquettes) >= 2 and all(etiquettes) and etiquettes[-1][0].isalpha()
        and not hote.endswith(HOTES_PRIVES)
    )


def verifier_hote_public(valeur: str) -> str:
    if not hote_public(valeur):
        raise ValueError("l'adresse doit pointer vers un site public")
    return valeur


class OffreBase(BaseModel):
    url: Url
    titre: texte(300, False)
    entreprise: texte(200, False)
    lieu: texte(200) = ""
    type: TypeOffre
    teletravail: Teletravail = ""
    description: texte(5000) = ""
    source: texte(100) = ""
    publiee_le: Optional[date] = None
    email: Annotated[texte(254), AfterValidator(verifier_email)] = ""


class OffreManuelle(OffreBase):
    statut: Statut = "enregistree"
    spontanee: bool = False


class OffreAgent(OffreBase):
    url: Annotated[Url, AfterValidator(verifier_hote_public)]
    email: texte(254) = ""

    @field_validator("email", mode="after")
    @classmethod
    def email_tolerant(cls, valeur):
        return valeur if EMAIL.match(valeur) else ""

    @field_validator("publiee_le", mode="before")
    @classmethod
    def date_tolerante(cls, valeur):
        if valeur is None:
            return None
        try:
            return date.fromisoformat(valeur)
        except (TypeError, ValueError):
            return None


class OffreModif(BaseModel):
    statut: Optional[Statut] = None
    notes: Optional[texte(5000)] = None


class ContactEntree(BaseModel):
    nom: texte(200, False)
    entreprise: texte(200) = ""
    poste: texte(200) = ""
    email: Annotated[texte(254), AfterValidator(verifier_email)] = ""
    telephone: texte(40) = ""
    linkedin: Annotated[texte(2000), AfterValidator(verifier_url_ou_vide)] = ""
    notes: texte(5000) = ""
    relance_le: Optional[date] = None
    dernier_echange_le: Optional[date] = None


class RechercheEntree(BaseModel):
    domaine: texte(500)
    type: Literal["stage", "alternance", "les_deux"]
    lieux: texte(500)
    mots_cles: texte(500)
    intervalle_heures: Optional[int] = Field(default=None, ge=0, le=168)


class PasseEntree(BaseModel):
    statut: Literal["ok", "partiel", "erreur", "annulee"]
    resume: texte(1000) = ""
    offres: list[Any] = Field(max_length=500)


def verifier_une_ligne(valeur: str) -> str:
    if "\n" in valeur or "\r" in valeur:
        raise ValueError("une seule ligne attendue")
    return valeur


DOMAINE = re.compile(r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?:/[^\s?#]*)?$")


def normaliser_domaine(valeur: str) -> str:
    v = re.sub(r"^[a-z][a-z0-9+.-]*://", "", valeur.strip().lower())
    v = re.sub(r"^www\.", "", v).rstrip("/")
    if len(v) > 200 or not DOMAINE.match(v):
        raise ValueError("domaine invalide")
    return v


def normaliser_domaines(valeurs: list[str]) -> list[str]:
    return list(dict.fromkeys(normaliser_domaine(v) for v in valeurs))


Domaine = Annotated[texte(300), AfterValidator(normaliser_domaine)]
UneLigne = AfterValidator(verifier_une_ligne)


class SourceEntree(BaseModel):
    nom: Annotated[texte(80, False), UneLigne]
    url: Domaine
    active: StrictBool


class SiteCarriereEntree(BaseModel):
    nom: Annotated[texte(80, False), UneLigne]
    url: Domaine
    active: StrictBool
    compte: StrictBool


class CompteEntree(BaseModel):
    domaine: Domaine
    identifiant: Annotated[texte(254, False), UneLigne]
    mot_de_passe: Optional[Annotated[str, StringConstraints(max_length=200), UneLigne]] = None


Ligne200 = Annotated[texte(200), UneLigne]
Lien200 = Annotated[texte(200), UneLigne, AfterValidator(verifier_url_ou_vide)]


def verifier_github(valeur: str) -> str:
    if valeur == "":
        return valeur
    try:
        return "https://github.com/" + extraire_pseudo(valeur)
    except ValueError:
        raise PydanticCustomError("github_invalide", MESSAGE_INVALIDE)


Github200 = Annotated[texte(200), UneLigne, AfterValidator(verifier_github)]


def verifier_naissance(valeur: str) -> str:
    if valeur == "":
        return valeur
    try:
        jour = date.fromisoformat(valeur)
    except ValueError:
        raise ValueError("date attendue au format AAAA-MM-JJ")
    if not date(1900, 1, 1) <= jour <= date.today():
        raise ValueError("date de naissance hors limites")
    return jour.isoformat()


class InfosCandidatEntree(BaseModel):
    email: Optional[Annotated[texte(200), UneLigne, AfterValidator(verifier_email)]] = None
    telephone: Optional[Ligne200] = None
    adresse: Optional[Ligne200] = None
    code_postal: Optional[Ligne200] = None
    ville: Optional[Ligne200] = None
    pays: Optional[Ligne200] = None
    linkedin: Optional[Lien200] = None
    site: Optional[Lien200] = None
    github: Optional[Github200] = None
    competences: Optional[texte(3000)] = None
    projets: Optional[texte(8000)] = None
    disponibilite: Optional[Ligne200] = None
    duree: Optional[Ligne200] = None
    permis: Optional[Ligne200] = None
    mobilite: Optional[Ligne200] = None
    pretentions: Optional[Ligne200] = None
    autorisation_travail: Optional[Ligne200] = None
    autres: Optional[texte(2000)] = None
    civilite: Optional[Literal["", "Monsieur", "Madame", "Autre"]] = None
    date_naissance: Optional[Annotated[str, AfterValidator(verifier_naissance)]] = None
    nationalite: Optional[Ligne200] = None
    preavis: Optional[Ligne200] = None
    niveau_etudes: Optional[Literal["", "Bac", "Bac+1", "Bac+2", "Bac+3", "Bac+4", "Bac+5", "Bac+6 et plus"]] = None
    ecole: Optional[Ligne200] = None
    formation: Optional[Ligne200] = None
    fin_etudes: Optional[Ligne200] = None
    langues: Optional[Ligne200] = None
    experience: Optional[Ligne200] = None
    handicap: Optional[Literal["", "Non", "Oui", "Je préfère ne pas répondre"]] = None


class GithubEntree(BaseModel):
    github: texte(200, False)


def verifier_date_ou_vide(valeur: str) -> str:
    if valeur == "":
        return valeur
    try:
        return date.fromisoformat(valeur).isoformat()
    except ValueError:
        raise ValueError("date attendue au format AAAA-MM-JJ")


class ParametresEntree(BaseModel):
    sites_carrieres: Optional[list[SiteCarriereEntree]] = Field(default=None, max_length=50)
    infos_candidat: Optional[InfosCandidatEntree] = None
    sources: Optional[list[SourceEntree]] = Field(default=None, max_length=50)
    sources_exclues: Optional[Annotated[list[Domaine], AfterValidator(normaliser_domaines)]] = Field(default=None, max_length=50)
    recherche_large: Optional[StrictBool] = None
    relance_jours: Optional[StrictInt] = Field(default=None, ge=1, le=60)
    relances_max: Optional[StrictInt] = Field(default=None, ge=0, le=5)
    modele_lettres: Optional[Literal["sonnet", "opus"]] = None
    boite_active: Optional[StrictBool] = None
    boite_intervalle_min: Optional[StrictInt] = Field(default=None, ge=5, le=120)
    mail_objet: Optional[Annotated[texte(300), UneLigne]] = None
    mail_corps: Optional[texte(5000)] = None
    mail_relance: Optional[texte(5000)] = None
    note_auto: Optional[StrictBool] = None
    verification_auto: Optional[StrictBool] = None
    mail_claude: Optional[StrictBool] = None
    objectif_semaine: Optional[StrictInt] = Field(default=None, ge=0, le=50)
    debut_vise: Optional[Annotated[str, AfterValidator(verifier_date_ou_vide)]] = None

    @field_validator("sources", "sites_carrieres", mode="after")
    @classmethod
    def sans_doublon(cls, valeur):
        if valeur is not None:
            urls = [s.url for s in valeur]
            if len(set(urls)) != len(urls):
                raise ValueError("doublon dans la liste")
        return valeur


class ProfilEntree(BaseModel):
    nom: Annotated[texte(200), AfterValidator(verifier_une_ligne)]
    lettre_modele: texte(10000)
    cv_modele: texte(15000)


class LettreEntree(BaseModel):
    lettre: texte(10000)
    cv: texte(15000)


class EnvoiEntree(BaseModel):
    a: Annotated[texte(254, False), AfterValidator(verifier_email)]
    objet: Annotated[texte(200, False), AfterValidator(verifier_une_ligne)]
    corps: texte(5000, False)
    cv: Literal["adapte", "origine"]
    relance: bool = False
    forcer: bool = False


class BrouillonEntree(BaseModel):
    a: texte(320)
    objet: Annotated[texte(300), AfterValidator(verifier_une_ligne)]
    corps: texte(10000)
    cv: Literal["adapte", "origine"]


class AgentLettreEntree(BaseModel):
    jeton: texte(100, False)
    brut: texte(40000)
    statut: Literal["en_cours", "prete", "erreur"]
    erreur: texte(1000) = ""


class ChampsFormulaireEntree(BaseModel):
    valeurs: dict[str, Union[StrictBool, texte(10000), None]] = Field(default={}, max_length=200)
    fichiers: dict[str, Optional[Literal["cv", "lettre"]]] = Field(default={}, max_length=200)


class ValiderEntree(BaseModel):
    maj_le: Optional[str] = None
    forcer: bool = False


class ChampAgent(BaseModel):
    id: Annotated[texte(200, False), UneLigne]
    label: texte(500)
    type: Literal["texte", "email", "tel", "zone", "choix", "radio", "case", "fichier", "date", "nombre"]
    requis: bool = False
    options: list[texte(300)] = Field(default=[], max_length=300)
    valeur: Union[StrictBool, texte(10000), None] = None
    fichier: Optional[Literal["cv", "lettre"]] = None
    a_completer: bool = False
    note: texte(500) = ""
    etape: Annotated[int, Field(ge=1, le=20)] = 1


class AgentFormulaireEntree(BaseModel):
    jeton: texte(100, False)
    statut: Literal["a_valider", "a_finir", "erreur", "envoye", "a_verifier"]
    raison: texte(500) = ""
    url: Annotated[texte(2000), AfterValidator(verifier_url_ou_vide)] = ""
    depart: Annotated[texte(2000), AfterValidator(verifier_url_ou_vide)] = ""
    champs: list[ChampAgent] = Field(default=[], max_length=200)

    @field_validator("champs", mode="after")
    @classmethod
    def ids_uniques(cls, valeur):
        ids = [c.id for c in valeur]
        if len(set(ids)) != len(ids):
            raise ValueError("identifiants de champ en double")
        return valeur


class DepuisLienEntree(BaseModel):
    url: Annotated[Url, AfterValidator(verifier_hote_public)]


class ControleEntree(BrouillonEntree):
    pass


class DemarchesEntree(BaseModel):
    faites: list[Annotated[texte(60, False), UneLigne]] = Field(max_length=50)


def verifier_instant(valeur: str) -> str:
    try:
        instant = datetime.fromisoformat(valeur)
    except ValueError:
        raise ValueError("date et heure ISO attendues")
    if instant.tzinfo is None:
        raise ValueError("le fuseau horaire est requis")
    return instant.isoformat()


class EntretienEntree(BaseModel):
    le: Annotated[texte(40, False), AfterValidator(verifier_instant)]
    duree_min: StrictInt = Field(default=60, ge=5, le=480)
    type: Literal["visio", "telephone", "sur_place"] = "visio"
    lien: Annotated[texte(2000), AfterValidator(verifier_url_ou_vide)] = ""
    lieu: Ligne200 = ""
    interlocuteur: Ligne200 = ""
    notes: texte(3000) = ""


class MessageEntree(BaseModel):
    but: Literal["prise_de_contact", "conseil", "recommandation", "relance"]
    offre_id: texte(100) = ""


LIEU = re.compile(r"^(?:\d{2}|2[AB]|97\d|\d{5})$")


def verifier_lieu(valeur: str) -> str:
    valeur = valeur.upper()
    if not LIEU.match(valeur):
        raise ValueError("département (33, 2A, 974) ou code postal attendu")
    return valeur


class ChercherEntreprisesEntree(BaseModel):
    secteur: Annotated[texte(100, False), UneLigne]
    lieu: Annotated[texte(5, False), AfterValidator(verifier_lieu)]
    tailles: list[Literal["1-9", "10-49", "50-249", "250+"]] = Field(default=[], max_length=4)


class AnalyserEntreprisesEntree(BaseModel):
    ids: list[texte(100, False)] = Field(min_length=1, max_length=5)


class EntrepriseModif(BaseModel):
    statut: Optional[Literal["proposee", "retenue", "ecartee"]] = None
    site: Optional[Annotated[texte(2000), AfterValidator(verifier_url_ou_vide)]] = None
    email: Optional[Annotated[texte(254), AfterValidator(verifier_email)]] = None


class EvenementModif(BaseModel):
    masque: StrictBool


class AgentTacheEntree(BaseModel):
    jeton: texte(100, False)
    statut: Literal["ok", "erreur"]
    resultat: Optional[dict[str, Any]] = None
    erreur: texte(1000) = ""


def court(maximum: int, une_ligne: bool = False):
    def nettoyer(valeur):
        if valeur is None:
            return ""
        if isinstance(valeur, (int, float)) and not isinstance(valeur, bool):
            valeur = str(valeur)
        if not isinstance(valeur, str):
            raise ValueError("texte attendu")
        if une_ligne:
            valeur = " ".join(valeur.split())
        return valeur.strip()[:maximum]

    return Annotated[str, BeforeValidator(nettoyer)]


def textes(maximum: int, nombre: int):
    def filtrer(valeur):
        if not isinstance(valeur, list):
            return []
        return [v.strip()[:maximum] for v in valeur if isinstance(v, str) and v.strip()][:nombre]

    return Annotated[list[str], BeforeValidator(filtrer)]


def tolerante(modele, nombre: int):
    def filtrer(valeur):
        if not isinstance(valeur, list):
            return []
        gardes = []
        for brut in valeur:
            try:
                gardes.append(modele.model_validate(brut))
            except ValidationError:
                continue
        return gardes[:nombre]

    return Annotated[list[modele], BeforeValidator(filtrer)]


def url_ou_vide(valeur):
    try:
        return valeur.strip() if isinstance(valeur, str) and len(valeur.strip()) <= 2000 and verifier_url(valeur.strip()) else ""
    except ValueError:
        return ""


def email_ou_vide(valeur):
    return valeur.strip() if isinstance(valeur, str) and len(valeur.strip()) <= 254 and EMAIL.match(valeur.strip()) else ""


def date_ou_none(valeur):
    try:
        return date.fromisoformat(valeur)
    except (TypeError, ValueError):
        return None


Identifiant = Annotated[str, BeforeValidator(lambda v: v.strip()[:100] if isinstance(v, str) else v), Field(min_length=1)]
Note = Annotated[int, Field(ge=1, le=5)]
NonVide = Field(min_length=1)


class NoteElement(BaseModel):
    offre_id: Identifiant
    note: Note
    pourquoi: court(1000) = ""
    points_forts: textes(300, 6) = []
    blocages: textes(300, 6) = []


class NoteResultat(BaseModel):
    notes: tolerante(NoteElement, 50)


class VerificationElement(BaseModel):
    offre_id: Identifiant
    etat: Literal["ouverte", "expiree", "inconnue"]
    raison: court(500) = ""


class VerificationResultat(BaseModel):
    offres: tolerante(VerificationElement, 50)


class AnnonceResultat(BaseModel):
    trouvee: StrictBool
    raison: court(500) = ""
    titre: court(300, True) = ""
    entreprise: court(200, True) = ""
    lieu: court(200, True) = ""
    type: Annotated[Literal["", "stage", "alternance"], BeforeValidator(lambda v: v if v in ("stage", "alternance") else "")] = ""
    teletravail: Annotated[Teletravail, BeforeValidator(lambda v: v if v in ("", "non", "partiel", "total") else "")] = ""
    description: court(5000) = ""
    publiee_le: Annotated[Optional[date], BeforeValidator(date_ou_none)] = None
    email: Annotated[str, BeforeValidator(email_ou_vide)] = ""


class ProblemeControle(BaseModel):
    gravite: Literal["bloquant", "attention"]
    ou: Literal["lettre", "cv", "mail"]
    extrait: court(500) = ""
    probleme: Annotated[court(500), NonVide]
    correction: court(1000) = ""


class ControleResultat(BaseModel):
    problemes: tolerante(ProblemeControle, 30)


class MailResultat(BaseModel):
    objet: Annotated[court(300, True), NonVide]
    corps: Annotated[court(10000), NonVide]


class QuestionEntretien(BaseModel):
    question: Annotated[court(500), NonVide]
    piste: court(1000) = ""


class ProjetEntretien(BaseModel):
    projet: Annotated[court(200), NonVide]
    pourquoi: court(500) = ""


class EntretienResultat(BaseModel):
    entreprise: court(2000) = ""
    questions: tolerante(QuestionEntretien, 15)
    projets: tolerante(ProjetEntretien, 8)
    a_demander: textes(300, 10)
    vigilance: textes(300, 10)


class MessageResultat(BaseModel):
    objet: court(300, True) = ""
    texte: Annotated[court(3000), NonVide]


class EntrepriseAnalysee(BaseModel):
    id: Identifiant
    site: Annotated[str, BeforeValidator(url_ou_vide)] = ""
    email: Annotated[str, BeforeValidator(email_ou_vide)] = ""
    pertinence: Note
    pourquoi: court(1000) = ""


class EntreprisesResultat(BaseModel):
    entreprises: tolerante(EntrepriseAnalysee, 5)


class EvenementTrouve(BaseModel):
    titre: Annotated[court(300, True), NonVide]
    type: Annotated[
        Literal["forum", "job_dating", "salon", "webinaire", "autre"],
        BeforeValidator(lambda v: v if v in ("forum", "job_dating", "salon", "webinaire") else "autre"),
    ] = "autre"
    debut: date
    fin: Annotated[Optional[date], BeforeValidator(date_ou_none)] = None
    lieu: court(200, True) = ""
    en_ligne: Annotated[bool, BeforeValidator(lambda v: v is True)] = False
    url: Annotated[str, BeforeValidator(url_ou_vide), NonVide]
    description: court(1000) = ""


class EvenementsResultat(BaseModel):
    evenements: tolerante(EvenementTrouve, 30)
