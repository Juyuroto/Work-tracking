import re
from datetime import date
from typing import Annotated, Any, Literal, Optional, Union
from urllib.parse import urlsplit, urlunsplit

from github import MESSAGE_INVALIDE, extraire_pseudo
from pydantic import AfterValidator, BaseModel, Field, StrictBool, StrictInt, StringConstraints, field_validator
from pydantic_core import PydanticCustomError

TypeOffre = Literal["stage", "alternance"]
Teletravail = Literal["", "non", "partiel", "total"]
Statut = Literal["nouvelle", "enregistree", "postulee", "entretien", "refusee", "acceptee", "ecartee", "reponse"]

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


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


def normaliser_url(url: str) -> str:
    m = urlsplit(url.strip())
    return urlunsplit((m.scheme.lower(), m.netloc.lower(), m.path.rstrip("/"), m.query, ""))


Url = Annotated[texte(2000, False), AfterValidator(verifier_url)]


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


class OffreAgent(OffreBase):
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


class GithubEntree(BaseModel):
    github: texte(200, False)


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
    champs: list[ChampAgent] = Field(default=[], max_length=200)

    @field_validator("champs", mode="after")
    @classmethod
    def ids_uniques(cls, valeur):
        ids = [c.id for c in valeur]
        if len(set(ids)) != len(ids):
            raise ValueError("identifiants de champ en double")
        return valeur
