import json
import urllib.error
import urllib.request


class ErreurApi(Exception):
    def __init__(self, code: int, detail: str):
        super().__init__(detail)
        self.code = code
        self.detail = detail


def extraire_detail(corps: bytes, code: int) -> str:
    try:
        detail = json.loads(corps).get("detail")
    except (ValueError, AttributeError):
        detail = None
    if isinstance(detail, list):
        detail = " ; ".join(str(d.get("msg", d)) if isinstance(d, dict) else str(d) for d in detail)
    return str(detail or f"Erreur {code}")[:300]


class Api:
    def __init__(self, base: str, delai: float = 15):
        self.base = base.rstrip("/")
        self.delai = delai

    def octets(self, methode: str, chemin: str, corps=None, delai=None) -> bytes:
        donnees = None
        entetes = {}
        if corps is not None:
            donnees = json.dumps(corps).encode()
            entetes["Content-Type"] = "application/json"
        requete = urllib.request.Request(self.base + chemin, data=donnees, method=methode, headers=entetes)
        try:
            with urllib.request.urlopen(requete, timeout=delai or self.delai) as reponse:
                return reponse.read()
        except urllib.error.HTTPError as e:
            raise ErreurApi(e.code, extraire_detail(e.read(), e.code)) from None
        except (urllib.error.URLError, OSError):
            raise ErreurApi(0, "API injoignable") from None

    def appel(self, methode: str, chemin: str, corps=None, delai=None):
        brut = self.octets(methode, chemin, corps, delai)
        try:
            return json.loads(brut) if brut else None
        except ValueError:
            raise ErreurApi(0, "Réponse illisible de l'API") from None
