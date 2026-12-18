import asyncio
import io
import json
import logging
import os
import re
import secrets
import sys
import tempfile
import time
import unicodedata
from pathlib import Path

import discord

from api import Api, ErreurApi
from cerveau import lire_offre, repondre, trier

ETAT = Path.home() / ".local/share/worktracking/bot.json"
INTERVALLE_ALERTES = 60
INTERVALLE_SUIVI = 15
HISTORIQUE_MAX = 20
VUES_MAX = 5000
EMAIL_VALIDE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
EMAIL_DANS_TEXTE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
STATUTS_REPRENABLES = ("nouvelle", "enregistree", "ecartee")
STATUTS_ECARTABLES = ("nouvelle", "enregistree")
DELAI_ENVOI = 90
ATTENTE_ENVOI_MAX = 1800
ATTENTE_MAIL_MAX = 300
ECHECS_MAX = 5
PIECES_MAX = 8 * 1024 * 1024
RECHERCHES_MAX = 20
OFFRES_CONTEXTE_MAX = 200
VERT, ROUGE, BLEU = 0x2ECC71, 0xE74C3C, 0x3498DB

MODELE_OBJET = "Candidature – {Type} – {poste}"
MODELE_CORPS = "\n\n".join([
    "Bonjour,",
    "Dans le cadre de ma recherche {de_type}, je vous adresse ma candidature pour le poste « {poste} » au sein de {entreprise}.",
    "Vous trouverez ci-joint mon CV ainsi que ma lettre de motivation.",
    "Je reste à votre disposition pour échanger à ce sujet.",
    "Cordialement,\n{nom}",
])

BOUTONS = {
    "interesse": ("Intéressé", discord.ButtonStyle.success),
    "ecarter": ("Pas pour moi", discord.ButtonStyle.secondary),
    "envoyer": ("Envoyer", discord.ButtonStyle.success),
    "envoyer_formulaire": ("Envoyer le formulaire", discord.ButtonStyle.success),
    "preparer_formulaire": ("Préparer le formulaire", discord.ButtonStyle.primary),
    "pas_maintenant": ("Pas maintenant", discord.ButtonStyle.secondary),
    "annuler_modif": ("Annuler la modif", discord.ButtonStyle.danger),
    "lancer": ("Lancer", discord.ButtonStyle.success),
    "annuler_recherche": ("Annuler", discord.ButtonStyle.secondary),
}

log = logging.getLogger("bot")


class Masque(logging.Filter):
    def __init__(self, secret: str):
        super().__init__()
        self.secret = secret

    def filter(self, record):
        if self.secret:
            record.msg = str(record.getMessage()).replace(self.secret, "***")
            record.args = ()
        return True


def raison(e: Exception) -> str:
    return f"{type(e).__name__}: {str(e)[:200]}"


def couper(texte, n: int) -> str:
    texte = str(texte or "")
    return texte if len(texte) <= n else texte[: n - 1] + "…"


def decouper(texte: str, n: int = 1900) -> list[str]:
    morceaux = []
    texte = texte.strip()
    while len(texte) > n:
        coupe = texte.rfind("\n", 0, n)
        if coupe < n // 2:
            coupe = n
        morceaux.append(texte[:coupe])
        texte = texte[coupe:].lstrip("\n")
    if texte:
        morceaux.append(texte)
    return morceaux


def normaliser(texte: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texte) if not unicodedata.combining(c)).lower()


def remplir(modele: str, offre: dict, nom: str) -> str:
    alternance = offre.get("type") == "alternance"
    valeurs = {
        "poste": offre.get("titre", ""),
        "entreprise": offre.get("entreprise", ""),
        "nom": nom,
        "Type": "Alternance" if alternance else "Stage",
        "de_type": "d'alternance" if alternance else "de stage",
    }
    if normaliser(valeurs["poste"]).startswith(normaliser(valeurs["Type"])):
        modele = re.sub(r"\{Type\}\s*[–—-]?\s*(?=\{poste\})", "", modele)
    return re.sub(r"\{(poste|entreprise|nom|Type|de_type)\}", lambda m: valeurs[m[1]], modele).strip()


def modele_ou(valeur, repli: str) -> str:
    return valeur if isinstance(valeur, str) and valeur.strip() else repli


def url_sure(url) -> str:
    return url if isinstance(url, str) and url.startswith(("http://", "https://")) else ""


def domaine_de(adresse: str) -> str:
    return adresse.rpartition("@")[2].lower()


def adresse_de(offre: dict) -> str:
    email = (offre.get("email") or "").strip()
    if EMAIL_VALIDE.match(email):
        return email
    trouve = EMAIL_DANS_TEXTE.search(offre.get("description") or "")
    return trouve[0] if trouve else ""


def mail_courant(offre: dict, lettre: dict, candidature: dict, parametres: dict, profil: dict):
    brouillon = candidature.get("brouillon") or {}
    ecrit = lettre.get("mail") or {}
    a = brouillon.get("a") or adresse_de(offre)
    if not a:
        return None
    nom = profil.get("nom", "")
    cv = brouillon.get("cv") or ("adapte" if (lettre.get("cv") or "").strip() else "origine")
    if cv == "adapte" and not (lettre.get("cv") or "").strip():
        cv = "origine"
    return {
        "a": a,
        "objet": brouillon.get("objet") or ecrit.get("objet") or remplir(modele_ou(parametres.get("mail_objet"), MODELE_OBJET), offre, nom)[:200],
        "corps": brouillon.get("corps") or ecrit.get("corps") or remplir(modele_ou(parametres.get("mail_corps"), MODELE_CORPS), offre, nom),
        "cv": cv,
    }


def champ_manquant(champ: dict) -> bool:
    if champ.get("a_completer"):
        return True
    if not champ.get("requis"):
        return False
    if champ.get("type") == "fichier":
        return not champ.get("fichier")
    valeur = champ.get("valeur")
    return valeur is None or valeur == "" or valeur is False


def afficher_valeur(champ: dict) -> str:
    valeur = champ.get("valeur")
    if valeur is True:
        return "oui"
    if valeur is False:
        return "non"
    if valeur is None or valeur == "":
        return f"({champ['fichier']})" if champ.get("fichier") else "—"
    return couper(str(valeur).replace("\n", " "), 150)


def etoiles(note: int) -> str:
    return "★" * note + "☆" * (5 - note)


def embed_resultat(titre: str, texte: str = "", couleur: int = VERT) -> discord.Embed:
    return discord.Embed(title=couper(titre, 256), description=couper(texte, 3500) or None, colour=couleur)


def embed_carte(offre: dict, note: int = 0, pourquoi: str = "") -> discord.Embed:
    e = discord.Embed(title=couper(offre["titre"], 256), url=url_sure(offre["url"]) or None, colour=BLEU)
    e.add_field(name="Entreprise", value=couper(offre["entreprise"], 200) or "—")
    e.add_field(name="Lieu", value=couper(offre.get("lieu"), 200) or "—")
    e.add_field(name="Type", value=offre.get("type", "—"))
    if note:
        e.add_field(name="Pertinence", value=couper(f"{etoiles(note)}\n{pourquoi}", 1000), inline=False)
    if url_sure(offre["url"]):
        e.add_field(name="Annonce", value=couper(offre["url"], 1000), inline=False)
    return e


def embed_offre(offre: dict) -> discord.Embed:
    e = embed_carte(offre)
    e.description = couper(offre.get("description"), 3500) or None
    e.add_field(name="Télétravail", value=offre.get("teletravail") or "—")
    e.add_field(name="Statut", value=offre.get("statut") or "—")
    return e


def ligne_demarche(c: dict) -> str:
    o = c["offre"]
    parts = [c["etape"] or "—"]
    if c.get("dernier_envoi_le"):
        parts.append(f"envoyée le {c['dernier_envoi_le'][:10]}")
    if c.get("nb_envois"):
        parts.append(f"{c['nb_envois']} envoi(s)")
    if c.get("derniere_reponse"):
        parts.append(f"réponse le {c['derniere_reponse']['le'][:10]}" + (f" ({c['reponses_non_lues']} non lue(s))" if c.get("reponses_non_lues") else ""))
    if c.get("relance_le"):
        parts.append(f"relance prévue le {c['relance_le'][:10]}")
    return f"- **{couper(o['entreprise'], 60)}** – {couper(o['titre'], 80)} : " + " · ".join(parts)


class Etat:
    def __init__(self, chemin: Path):
        self.chemin = chemin
        self.d = {"init": False, "vues": [], "suivies": {}, "historique": [], "active": None, "derniere_passe": None}
        try:
            lu = json.loads(chemin.read_text())
            if isinstance(lu, dict):
                self.d.update(lu)
        except (OSError, ValueError):
            pass

    def sauver(self):
        self.d["vues"] = self.d["vues"][-VUES_MAX:]
        self.chemin.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        fd, tmp = tempfile.mkstemp(dir=self.chemin.parent, suffix=".tmp")
        try:
            with os.fdopen(fd, "w") as f:
                json.dump(self.d, f)
            os.chmod(tmp, 0o600)
            os.replace(tmp, self.chemin)
        except BaseException:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise


class Bouton(discord.ui.DynamicItem[discord.ui.Button], template=r"wt:(?P<action>[a-z_]+):(?P<id>[0-9a-f]+)"):
    def __init__(self, action: str, offre_id: str, disabled: bool = False):
        libelle, style = BOUTONS[action]
        super().__init__(discord.ui.Button(label=libelle, style=style, custom_id=f"wt:{action}:{offre_id}", disabled=disabled))
        self.action = action
        self.offre_id = offre_id

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(match["action"], match["id"])

    async def interaction_check(self, interaction) -> bool:
        if interaction.user.id != interaction.client.user_id:
            await interaction.response.send_message("Pas pour toi", ephemeral=True)
            return False
        return True

    async def callback(self, interaction):
        await interaction.client.clic(interaction, self.action, self.offre_id)


class Bot(discord.Client):
    def __init__(self, api: Api, etat: Etat, user_id: int, app_url: str = ""):
        intents = discord.Intents.none()
        intents.dm_messages = True
        super().__init__(intents=intents, allowed_mentions=discord.AllowedMentions.none())
        self.wt = api
        self.etat = etat
        self.user_id = user_id
        self.app_url = app_url if app_url.startswith(("http://", "https://")) else ""
        self.canal = None
        self.file = asyncio.Queue()
        self.verrous = {}
        self.taches = []
        self.recherche_postee = False

    async def setup_hook(self):
        self.add_dynamic_items(Bouton)
        for fonction, delai in ((self.alertes, INTERVALLE_ALERTES), (self.suivi, INTERVALLE_SUIVI)):
            self.taches.append(asyncio.create_task(self.boucle(fonction, delai)))
        self.taches.append(asyncio.create_task(self.conversation()))

    async def boucle(self, fonction, delai: float):
        await self.wait_until_ready()
        while True:
            try:
                await fonction()
            except Exception as e:
                log.warning("%s : %s", fonction.__name__, raison(e))
            await asyncio.sleep(delai)

    async def appel(self, methode: str, chemin: str, corps=None, delai=None):
        return await asyncio.to_thread(self.wt.appel, methode, chemin, corps, delai)

    def verrou(self, offre_id: str) -> asyncio.Lock:
        return self.verrous.setdefault(offre_id, asyncio.Lock())

    async def octets(self, chemin: str) -> bytes:
        return await asyncio.to_thread(self.wt.octets, "GET", chemin)

    async def obtenir_canal(self):
        if self.canal is None:
            utilisateur = await self.fetch_user(self.user_id)
            self.canal = await utilisateur.create_dm()
        return self.canal

    async def dire(self, texte: str):
        canal = await self.obtenir_canal()
        for morceau in decouper(texte):
            await canal.send(morceau)

    async def offres(self) -> list:
        return await self.appel("GET", "/api/offres")

    async def offre(self, offre_id: str) -> dict:
        for o in await self.offres():
            if o["id"] == offre_id:
                return o
        raise ErreurApi(404, "Offre introuvable")

    def vue(self, offre_id: str, actions, desactive: bool = False, bloques=(), lien: bool = True) -> discord.ui.View:
        vue = discord.ui.View(timeout=None)
        for action in actions:
            vue.add_item(Bouton(action, offre_id, disabled=desactive or action in bloques))
        if lien and self.app_url:
            vue.add_item(discord.ui.Button(label="Voir dans l'app", url=f"{self.app_url}/#/candidature/{offre_id}"))
        return vue

    def suivre(self, offre_id: str):
        self.etat.d["suivies"][offre_id] = {"msg": None, "signature": None, "phase": "prep", "boutons": [], "bloques": []}

    async def alertes(self):
        recherche = await self.appel("GET", "/api/recherche")
        derniere = recherche.get("derniere_passe")
        passe = derniere.get("le") if isinstance(derniere, dict) else None
        e = self.etat.d
        if not e["init"]:
            e["vues"] = [o["id"] for o in await self.offres()]
            e["derniere_passe"] = passe
            e["init"] = True
            self.etat.sauver()
            return
        if passe is None or passe == e["derniere_passe"]:
            return
        nouvelles = [o for o in await self.offres() if o["statut"] == "nouvelle" and o["id"] not in e["vues"]]
        cartes = []
        if nouvelles:
            profil = await self.appel("GET", "/api/profil")
            envoi = [
                {k: o.get(k, "") for k in ("id", "titre", "entreprise", "lieu", "type", "url")} | {"description": (o.get("description") or "")[:1500]}
                for o in nouvelles
            ]
            notes = await asyncio.to_thread(trier, envoi, {"nom": profil.get("nom", ""), "cv": (profil.get("cv_modele") or "")[:6000]}, recherche)
            if notes is None:
                return
            par_note = {n["offre_id"]: n for n in notes}
            cartes = sorted(((o, par_note.get(o["id"], {"note": 0, "pourquoi": ""})) for o in nouvelles), key=lambda c: -c[1]["note"])
        if cartes:
            canal = await self.obtenir_canal()
            for offre, n in cartes:
                await canal.send(embed=embed_carte(offre, n["note"], n["pourquoi"]), view=self.vue(offre["id"], ("interesse", "ecarter"), lien=False))
                e["vues"].append(offre["id"])
                self.etat.sauver()
        e["derniere_passe"] = passe
        self.etat.sauver()

    async def interesse(self, offre_id: str) -> str:
        offre = await self.offre(offre_id)
        if offre["statut"] not in STATUTS_REPRENABLES:
            return f"Cette offre est déjà au statut « {offre['statut']} »."
        await self.appel("PATCH", f"/api/offres/{offre_id}", {"statut": "enregistree"})
        lettre = await self.appel("GET", f"/api/offres/{offre_id}/lettre")
        if lettre.get("statut") not in ("demandee", "en_cours", "prete"):
            try:
                await self.appel("POST", f"/api/offres/{offre_id}/lettre")
            except ErreurApi as e:
                if e.code != 409:
                    return f"Je n'ai pas pu demander la lettre : {e.detail}"
        self.suivre(offre_id)
        self.etat.d["active"] = offre_id
        self.etat.sauver()
        return "Je prépare ta candidature…"

    async def ajouter_offre(self, action: dict):
        await self.dire("Je cherche l'entreprise…" if action["spontanee"] else "Je lis l'offre…")
        recherche = await self.appel("GET", "/api/recherche")
        canal = await self.obtenir_canal()
        async with canal.typing():
            offre = await asyncio.to_thread(lire_offre, action, recherche)
        if "raison" in offre:
            await self.dire(offre["raison"])
            return
        try:
            cree = await self.appel("POST", "/api/offres", {**offre, "statut": "nouvelle"})
        except ErreurApi as e:
            if e.code != 409:
                raise
            cle = offre["url"].split("#")[0].rstrip("/").lower()
            cree = next((o for o in await self.offres() if o["url"].split("#")[0].rstrip("/").lower() == cle), None)
            if cree is None:
                await self.dire("Cette offre est déjà dans l'app.")
                return
        sans_mail = " Pas d'adresse mail trouvée : je cherche son formulaire de candidature spontanée." if offre["spontanee"] and not offre["email"] else ""
        await self.dire(f"Ajoutée : {couper(cree['titre'], 100)} — {couper(cree['entreprise'], 60)}.{sans_mail} " + await self.interesse(cree["id"]))

    async def ecarter(self, offre_id: str) -> str:
        offre = await self.offre(offre_id)
        if offre["statut"] not in STATUTS_ECARTABLES:
            return "Déjà en cours de candidature : je n'y touche pas."
        await self.appel("PATCH", f"/api/offres/{offre_id}", {"statut": "ecartee"})
        self.etat.d["suivies"].pop(offre_id, None)
        self.etat.sauver()
        return f"« {offre['titre']} » est écartée."

    async def proposer_recherche(self, action: dict):
        if self.recherche_postee:
            return
        self.recherche_postee = True
        recherche = await self.appel("GET", "/api/recherche")
        corps = {"domaine": recherche.get("domaine", ""), "type": recherche.get("type", "les_deux"), "lieux": recherche.get("lieux", ""),
                 "mots_cles": recherche.get("mots_cles", ""), "intervalle_heures": recherche.get("intervalle_heures")}
        for cle in ("domaine", "lieux", "mots_cles"):
            if cle in action:
                corps[cle] = action[cle]
        if "type_offre" in action:
            corps["type"] = action["type_offre"]
        jeton = secrets.token_hex(8)
        propositions = self.etat.d.setdefault("recherches", {})
        propositions[jeton] = corps
        for ancien in list(propositions)[:-RECHERCHES_MAX]:
            del propositions[ancien]
        self.etat.sauver()
        canal = await self.obtenir_canal()
        await canal.send(
            f"Lancer la recherche avec : domaine {corps['domaine'] or 'tous'}, lieux {corps['lieux'] or 'toute la France'}, "
            f"mots-clés {corps['mots_cles'] or 'aucun'} ({corps['type']}) ?",
            view=self.vue(jeton, ("lancer", "annuler_recherche"), lien=False),
        )

    async def clic_recherche(self, interaction, action: str, jeton: str):
        corps = self.etat.d.setdefault("recherches", {}).pop(jeton, None)
        self.etat.sauver()
        await interaction.response.edit_message(view=None)
        if corps is None:
            await interaction.followup.send("Cette proposition n'est plus valable.")
        elif action == "annuler_recherche":
            await interaction.followup.send("Ok, je ne lance rien.")
        else:
            await self.appel("PUT", "/api/recherche", corps)
            await self.appel("POST", "/api/recherche/lancer")
            await interaction.followup.send("Recherche lancée.")

    async def clic(self, interaction, action: str, offre_id: str):
        try:
            if action in ("lancer", "annuler_recherche"):
                await self.clic_recherche(interaction, action, offre_id)
                return
            self.etat.d["active"] = offre_id
            self.etat.sauver()
            if action == "interesse":
                await interaction.response.defer()
                texte = await self.interesse(offre_id)
                await interaction.message.edit(view=None)
                await interaction.followup.send(texte)
            elif action == "ecarter":
                await interaction.response.defer()
                texte = await self.ecarter(offre_id)
                await interaction.message.edit(view=None)
                await interaction.followup.send(texte)
            elif action == "pas_maintenant":
                await interaction.response.defer()
                self.etat.d["suivies"].pop(offre_id, None)
                self.etat.d.get("anciennes", {}).pop(offre_id, None)
                self.etat.sauver()
                await interaction.message.edit(view=None)
                await interaction.followup.send("Ok, je laisse cette candidature de côté.")
            elif action == "annuler_modif":
                await interaction.response.defer()
                ancienne = self.etat.d.get("anciennes", {}).get(offre_id)
                if ancienne is None:
                    await interaction.followup.send("Il n'y a plus de modification à annuler.")
                    return
                await self.appel("PUT", f"/api/offres/{offre_id}/lettre", ancienne)
                self.etat.d["anciennes"].pop(offre_id, None)
                self.etat.sauver()
                await interaction.message.edit(view=None)
                await interaction.followup.send("Ancienne lettre remise.")
                await self.poster_apercu(offre_id)
            elif action == "preparer_formulaire":
                await self.preparer_formulaire(interaction, offre_id)
            elif action in ("envoyer", "envoyer_formulaire"):
                await self.envoyer(interaction, action, offre_id)
        except ErreurApi as e:
            await interaction.followup.send(f"Impossible : {e.detail}")
        except Exception as e:
            log.warning("clic %s : %s", action, raison(e))
            await interaction.followup.send("Une erreur est survenue, réessaie.")

    async def preparer_formulaire(self, interaction, offre_id: str):
        suivie = self.etat.d["suivies"].get(offre_id)
        if suivie is None or suivie.get("phase") != "apercu" or interaction.message.id != suivie["msg"]:
            await interaction.response.edit_message(view=None)
            await interaction.followup.send("Cet aperçu n'est plus à jour : utilise le dernier.")
            return
        await interaction.response.edit_message(view=None)
        apercu = await self.construire(offre_id, avec_fichiers=False)
        if apercu["signature"] != suivie["signature"] or "preparer_formulaire" not in apercu["boutons"]:
            await interaction.followup.send("Cet aperçu n'est plus à jour : utilise le dernier.")
            return
        suivie["phase"] = "prep"
        self.etat.sauver()
        try:
            await self.appel("POST", f"/api/offres/{offre_id}/formulaire/preparer")
        except Exception:
            suivie["phase"] = "apercu"
            self.etat.sauver()
            raise
        await interaction.followup.send("Je prépare le formulaire, je te préviens quand il est prêt.")

    async def envoyer(self, interaction, action: str, offre_id: str):
        suivie = self.etat.d["suivies"].get(offre_id)
        if suivie is not None and suivie.get("phase") == "envoi":
            await interaction.response.send_message("Un envoi est déjà en cours pour cette offre.", ephemeral=True)
            return
        if suivie is None or suivie.get("phase") != "apercu":
            await interaction.response.send_message("Cette candidature n'est plus suivie : demande-moi de te la montrer à nouveau.", ephemeral=True)
            return
        if interaction.message.id != suivie["msg"]:
            await interaction.response.edit_message(view=None)
            await interaction.followup.send("Cet aperçu n'est plus à jour : utilise le dernier.")
            return
        genre = "formulaire" if action == "envoyer_formulaire" else "mail"
        suivie.update(phase="envoi", kind=genre, envoi_le=time.time())
        self.etat.sauver()
        await interaction.response.edit_message(view=self.vue(offre_id, suivie["boutons"], desactive=True))
        message = interaction.message
        parti = False
        try:
            apercu = await self.construire(offre_id, avec_fichiers=False)
            if apercu["signature"] != suivie["signature"] or apercu["kind"] != genre or apercu["envoi"] not in suivie["boutons"]:
                suivie["phase"] = "apercu"
                await message.edit(view=None)
                await interaction.followup.send("Ça a changé depuis l'aperçu : relis avant d'envoyer")
                await self.poster_apercu(offre_id)
                return
            parti = True
            if genre == "formulaire":
                await self.appel("POST", f"/api/offres/{offre_id}/formulaire/valider", {"maj_le": suivie["signature"]}, DELAI_ENVOI)
                await message.edit(embed=embed_resultat("Envoi du formulaire en cours…", "Je te dis dès que c'est parti.", BLEU), attachments=[], view=None)
            else:
                resultat = await self.appel("POST", f"/api/offres/{offre_id}/envoyer", apercu["payload"], DELAI_ENVOI)
                self.etat.d["suivies"].pop(offre_id, None)
                self.etat.d.get("anciennes", {}).pop(offre_id, None)
                await message.edit(embed=embed_resultat(f"Envoyé à {resultat.get('envoyee_a', apercu['payload']['a'])}"), attachments=[], view=None)
            self.etat.sauver()
        except Exception as e:
            code = e.code if isinstance(e, ErreurApi) else 0
            detail = e.detail if isinstance(e, ErreurApi) else "erreur interne"
            if not isinstance(e, ErreurApi):
                log.warning("envoi : %s", raison(e))
            if parti and code == 0:
                self.etat.sauver()
                await message.edit(embed=embed_resultat("Envoi incertain", "Je ne sais pas si c'est parti : vérifie dans l'app avant de renvoyer.", ROUGE), attachments=[], view=None)
                await interaction.followup.send("Je ne sais pas si c'est parti : vérifie dans l'app avant de renvoyer.")
                return
            suivie["phase"] = "apercu"
            self.etat.sauver()
            await message.edit(view=self.vue(offre_id, suivie["boutons"], bloques=suivie["bloques"]))
            await interaction.followup.send(f"Envoi impossible : {detail}")

    async def donnees(self, offre_id: str):
        offre, lettre, formulaire, candidature, parametres, profil = await asyncio.gather(
            self.offre(offre_id),
            self.appel("GET", f"/api/offres/{offre_id}/lettre"),
            self.appel("GET", f"/api/offres/{offre_id}/formulaire"),
            self.appel("GET", f"/api/offres/{offre_id}/candidature"),
            self.appel("GET", "/api/parametres"),
            self.appel("GET", "/api/profil"),
        )
        return offre, lettre, formulaire, candidature, parametres, profil

    async def pieces(self, offre_id: str, capture: bool):
        fichiers = []
        omis = []
        total = 0
        demandes = [("Lettre.pdf", f"/api/offres/{offre_id}/lettre.pdf"), ("CV.pdf", f"/api/offres/{offre_id}/cv.pdf?repli=1")]
        if capture:
            demandes = [("capture.png", f"/api/offres/{offre_id}/formulaire/capture.png?type=preparation")]
        for nom, chemin in demandes:
            try:
                brut = await self.octets(chemin)
            except ErreurApi as e:
                if e.code != 404:
                    raise
                continue
            if total + len(brut) > PIECES_MAX:
                omis.append(nom)
                continue
            total += len(brut)
            fichiers.append(discord.File(io.BytesIO(brut), filename=nom))
        return fichiers, omis

    async def construire(self, offre_id: str, avec_fichiers: bool = True) -> dict:
        offre, lettre, formulaire, candidature, parametres, profil = await self.donnees(offre_id)
        titre = couper(f"{offre['titre']} — {offre['entreprise']}", 256)
        lettre_prete = lettre.get("statut") == "prete" and bool((lettre.get("lettre") or "").strip())
        statut = formulaire.get("statut")
        resultat = {"kind": "fiche", "envoi": None, "payload": None, "fichiers": [], "boutons": ["pas_maintenant"], "bloques": []}
        pieds = []
        lien_offre = url_sure(offre["url"])
        envois = [e for e in candidature.get("envois") or [] if not e.get("relance")]
        if envois:
            premier = envois[0]
            canal = "formulaire" if premier.get("canal") == "formulaire" else "mail"
            embed = discord.Embed(title=couper(f"Candidature : {titre}", 256), url=lien_offre or None, colour=BLEU)
            embed.description = f"Candidature déjà envoyée le {(premier.get('le') or '')[:10]} par {canal}."
            resultat.update(signature=json.dumps([offre["url"], premier.get("le")]), embed=embed)
            return resultat
        if statut in ("a_valider", "a_finir"):
            champs = sorted(formulaire.get("champs") or [], key=lambda c: not champ_manquant(c))
            etapes = sorted({c.get("etape") or 1 for c in champs})
            lignes = []
            for etape in etapes:
                if len(etapes) > 1:
                    lignes.append(f"\n__**Étape {etape}**__")
                for c in champs:
                    if (c.get("etape") or 1) != etape:
                        continue
                    marque = "⚠ " if champ_manquant(c) else ""
                    note = f" — {c['note']}" if c.get("note") else ""
                    lignes.append(f"{marque}**{couper(c.get('label') or c['id'], 100)}** : {afficher_valeur(c)}{note}")
            embed = discord.Embed(title=couper(f"Formulaire : {titre}", 256), url=lien_offre or None, colour=BLEU)
            resultat.update(kind="formulaire", signature=formulaire.get("maj_le"))
            if statut == "a_finir":
                lien = url_sure(formulaire.get("url")) or lien_offre
                embed.description = couper(f"À finir toi-même sur le site : {formulaire.get('raison') or 'étape manuelle'}\n{lien}\n\n" + "\n".join(lignes), 3900)
            else:
                bloque = any(champ_manquant(c) for c in champs)
                resultat.update(envoi="envoyer_formulaire", bloques=["envoyer_formulaire"] if bloque else [])
                resultat["boutons"].insert(0, "envoyer_formulaire")
                aide = "\n\nIl reste des champs ⚠ : réponds-moi ici (« le champ X, c'est … »)." if bloque else ""
                tete = f"⚠ {couper(formulaire['raison'], 300)}\n\n" if (formulaire.get("raison") or "").strip() else ""
                info = "\n\nTes réponses ont pu être enregistrées en brouillon sur le portail, mais la candidature ne part qu'au clic sur « Envoyer le formulaire »."
                embed.description = tete + couper("\n".join(lignes).strip(), 3700 - len(tete)) + info + aide
            if avec_fichiers and formulaire.get("capture"):
                resultat["fichiers"], omis = await self.pieces(offre_id, capture=True)
                if resultat["fichiers"]:
                    embed.set_image(url="attachment://capture.png")
                if omis:
                    pieds.append("Capture trop volumineuse, non jointe.")
            if pieds:
                embed.set_footer(text=" ".join(pieds))
            resultat["embed"] = embed
            return resultat
        mail = mail_courant(offre, lettre, candidature, parametres, profil)
        if mail:
            payload = {k: mail[k] for k in ("a", "objet", "corps", "cv")}
            embed = discord.Embed(title=couper(f"Candidature : {titre}", 256), url=lien_offre or None, colour=BLEU)
            email_offre = (offre.get("email") or "").strip()
            alerte = ""
            if not email_offre or domaine_de(mail["a"]) != domaine_de(email_offre):
                alerte = "⚠ Adresse différente de celle de l'annonce\n"
            embed.description = couper(f"{alerte}**À** : {mail['a']}\n**Objet** : {mail['objet']}\n\n{mail['corps']}", 3900)
            resultat.update(kind="mail", payload=payload, signature=json.dumps([payload, lettre.get("maj_le")]))
            if lettre_prete:
                resultat["envoi"] = "envoyer"
                resultat["boutons"].insert(0, "envoyer")
            else:
                pieds.append("La lettre n'est pas prête : l'envoi est impossible pour l'instant.")
        else:
            embed = discord.Embed(title=couper(f"Candidature : {titre}", 256), url=lien_offre or None, colour=BLEU)
            lien = lien_offre or "sur le site de l’offre"
            if statut in ("a_preparer", "en_preparation"):
                cible = "sa page de candidature spontanée" if offre.get("spontanee") else "l'offre"
                embed.description = f"Pas d'adresse mail : je cherche {cible} sur le site carrières de l'entreprise pour y préparer le formulaire, je te le montre dès qu'il est prêt.\nAnnonce : {lien}"
            elif statut == "erreur":
                embed.description = f"La préparation du formulaire a échoué : {couper(formulaire.get('raison') or formulaire.get('note') or 'raison inconnue', 500)}\n{lien}"
            else:
                embed.description = f"Pas d'adresse mail ni de formulaire connu : ta lettre est prête, postule ici : {lien}"
                if statut in (None, "aucun", "annule"):
                    resultat["boutons"].insert(0, "preparer_formulaire")
            resultat.update(signature=json.dumps([offre["url"], lettre.get("maj_le"), statut]))
        if offre_id in self.etat.d.get("anciennes", {}):
            embed.add_field(name="Lettre modifiée par le bot", value="Tu peux revenir à l'ancienne version.", inline=False)
            resultat["boutons"].insert(len(resultat["boutons"]) - 1, "annuler_modif")
        if avec_fichiers:
            resultat["fichiers"], omis = await self.pieces(offre_id, capture=False)
            if omis:
                pieds.append(f"Pièce(s) trop volumineuse(s), non jointe(s) : {', '.join(omis)}.")
        if pieds:
            embed.set_footer(text=" ".join(pieds))
        resultat["embed"] = embed
        return resultat

    async def poster_apercu(self, offre_id: str, une_fois: bool = False):
        async with self.verrou(offre_id):
            if une_fois and (self.etat.d["suivies"].get(offre_id) or {}).get("phase") != "prep":
                return
            apercu = await self.construire(offre_id)
            canal = await self.obtenir_canal()
            ancien = (self.etat.d["suivies"].get(offre_id) or {}).get("msg")
            if ancien:
                try:
                    await (await canal.fetch_message(ancien)).edit(view=None)
                except Exception as e:
                    log.info("ancien aperçu : %s", raison(e))
            message = await canal.send(embed=apercu["embed"], files=apercu["fichiers"], view=self.vue(offre_id, apercu["boutons"], bloques=apercu["bloques"]))
            self.etat.d["suivies"][offre_id] = {
                "msg": int(message.id), "signature": apercu["signature"], "phase": "apercu",
                "boutons": apercu["boutons"], "bloques": apercu["bloques"],
            }
            self.etat.d["active"] = offre_id
            self.etat.sauver()

    async def mettre_a_jour(self, offre_id: str, embed: discord.Embed):
        canal = await self.obtenir_canal()
        mid = (self.etat.d["suivies"].get(offre_id) or {}).get("msg")
        try:
            await (await canal.fetch_message(mid)).edit(embed=embed, attachments=[], view=None)
        except Exception:
            await canal.send(embed=embed)

    async def suivi(self):
        for offre_id, suivie in list(self.etat.d["suivies"].items()):
            try:
                await self.avancer(offre_id, suivie)
                suivie["echecs"] = 0
            except ErreurApi as e:
                if e.code == 404:
                    self.etat.d["suivies"].pop(offre_id, None)
                    self.etat.sauver()
                elif e.code == 0:
                    log.info("suivi %s : %s", offre_id, e.detail)
                else:
                    await self.echec(offre_id, suivie, e.detail)
            except Exception as e:
                await self.echec(offre_id, suivie, raison(e))

    async def echec(self, offre_id: str, suivie: dict, detail: str):
        suivie["echecs"] = suivie.get("echecs", 0) + 1
        log.warning("suivi %s : %s", offre_id, detail)
        if suivie["echecs"] >= ECHECS_MAX:
            self.etat.d["suivies"].pop(offre_id, None)
            self.etat.sauver()
            await self.dire(f"J'abandonne le suivi d'une candidature après {ECHECS_MAX} échecs ({couper(detail, 150)}) : regarde dans l'app.")

    async def avancer(self, offre_id: str, suivie: dict):
        if suivie["phase"] == "apercu":
            return
        if suivie["phase"] == "envoi":
            statut = (await self.appel("GET", f"/api/offres/{offre_id}/formulaire")).get("statut") if suivie.get("kind") == "formulaire" else None
            if statut == "envoye":
                await self.mettre_a_jour(offre_id, embed_resultat("Formulaire envoyé", "Ta candidature est partie sur le site."))
            elif statut in ("a_verifier", "erreur"):
                formulaire = await self.appel("GET", f"/api/offres/{offre_id}/formulaire")
                await self.mettre_a_jour(offre_id, embed_resultat("Envoi du formulaire à vérifier", formulaire.get("raison") or "Vérifie sur le site.", ROUGE))
            elif time.time() - suivie.get("envoi_le", 0) > ATTENTE_ENVOI_MAX:
                await self.dire("Pas de résultat d'envoi depuis 30 minutes : je ne suis plus cette candidature, vérifie dans l'app.")
            else:
                return
            self.etat.d["suivies"].pop(offre_id, None)
            self.etat.sauver()
            return
        lettre = await self.appel("GET", f"/api/offres/{offre_id}/lettre")
        formulaire = await self.appel("GET", f"/api/offres/{offre_id}/formulaire")
        statut = formulaire.get("statut")
        if lettre.get("statut") == "erreur":
            self.etat.d["suivies"].pop(offre_id, None)
            self.etat.sauver()
            await self.dire(f"La lettre n'a pas pu être écrite : {lettre.get('erreur') or 'erreur inconnue'}")
            return
        if lettre.get("statut") != "prete" or statut in ("a_preparer", "en_preparation"):
            return
        mails = await self.appel("GET", f"/api/taches?type=mail&cible={offre_id}")
        if mails and mails[0]["statut"] in ("demandee", "en_cours") and time.time() - suivie.setdefault("mail_depuis", time.time()) < ATTENTE_MAIL_MAX:
            return
        await self.poster_apercu(offre_id, une_fois=True)

    async def on_message(self, message):
        if message.author.bot or message.guild is not None or message.author.id != self.user_id:
            return
        texte = (message.content or "").strip()
        if texte:
            await self.file.put(texte[:4000])

    async def conversation(self):
        await self.wait_until_ready()
        while True:
            texte = await self.file.get()
            try:
                await self.echanger(texte)
            except Exception as e:
                log.warning("conversation : %s", raison(e))

    async def contexte(self) -> dict:
        profil, recherche, offres, candidatures = await asyncio.gather(
            self.appel("GET", "/api/profil"), self.appel("GET", "/api/recherche"), self.offres(), self.appel("GET", "/api/candidatures")
        )
        etapes = {c["offre"]["id"]: c["etape"] for c in candidatures if c.get("etape")}
        contexte = {
            "profil": {"nom": profil.get("nom", "")},
            "recherche": {k: recherche.get(k, "") for k in ("domaine", "type", "lieux", "mots_cles")},
            "offres": [
                {"id": o["id"], "titre": couper(o.get("titre"), 70), "entreprise": couper(o.get("entreprise"), 40),
                 "lieu": couper(o.get("lieu"), 30), "type": o.get("type", ""), "statut": o.get("statut", ""),
                 **({"etape": etapes[o["id"]]} if o["id"] in etapes else {})}
                for o in offres[:OFFRES_CONTEXTE_MAX]
            ],
            "offre_active": None,
        }
        active = self.etat.d.get("active")
        if active and any(o["id"] == active for o in offres):
            offre, lettre, formulaire, candidature, parametres, profil = await self.donnees(active)
            mail = mail_courant(offre, lettre, candidature, parametres, profil)
            fiche = None
            if formulaire.get("statut") not in (None, "aucun"):
                cles = ("id", "label", "type", "requis", "options", "valeur", "a_completer", "note")
                fiche = {
                    "statut": formulaire["statut"], "maj_le": formulaire.get("maj_le"),
                    "champs": [{k: c.get(k) for k in cles} for c in formulaire.get("champs") or []],
                }
            contexte["offre_active"] = {
                "id": offre["id"], "titre": offre["titre"], "entreprise": offre["entreprise"], "url": offre["url"], "email": offre.get("email") or "",
                "description": offre.get("description", ""), "lettre": lettre.get("lettre", ""), "cv": lettre.get("cv", ""),
                "mail": {k: mail[k] for k in ("a", "objet", "corps")} if mail else None, "formulaire": fiche,
            }
        return contexte

    async def echanger(self, texte: str):
        canal = await self.obtenir_canal()
        historique = self.etat.d["historique"]
        historique.append({"role": "utilisateur", "texte": texte})
        del historique[:-HISTORIQUE_MAX]
        self.recherche_postee = False
        async with canal.typing():
            try:
                contexte = await self.contexte()
            except ErreurApi as e:
                await self.dire(f"L'app ne répond pas ({e.detail}), réessaie dans un moment.")
                return
            sortie = await asyncio.to_thread(repondre, list(historique), contexte)
        reponse = sortie["reponse"].strip()
        actions = sortie["actions"]
        if reponse:
            historique.append({"role": "bot", "texte": reponse})
            del historique[:-HISTORIQUE_MAX]
        self.etat.sauver()
        if reponse:
            await self.dire(reponse)
        if actions:
            offres = await self.offres()
            for action in actions:
                try:
                    await self.executer(action, offres)
                except ErreurApi as e:
                    await self.dire(f"Je n'ai pas pu le faire : {e.detail}")
                except Exception as e:
                    log.warning("action : %s", raison(e))
                    await self.dire("Je n'ai pas pu exécuter une des actions.")

    async def executer(self, action, offres: list):
        genre = action["type"]
        if genre == "lancer_recherche":
            await self.proposer_recherche(action)
            return
        if genre == "recapituler_demarches":
            await self.recapituler()
            return
        if genre == "ajouter_offre":
            await self.ajouter_offre(action)
            return
        if genre == "afficher_document" and "offre_id" not in action:
            await self.afficher_document(action["document"], None)
            return
        offre_id = action["offre_id"]
        offre = next((o for o in offres if o["id"] == offre_id), None)
        if offre is None:
            await self.dire("Cette offre n'existe pas, j'ignore l'action.")
            return
        self.etat.d["active"] = offre_id
        if genre == "interesse":
            await self.dire(await self.interesse(offre_id))
        elif genre == "ecarter":
            await self.dire(await self.ecarter(offre_id))
        elif genre == "montrer":
            await self.montrer(offre)
        elif genre == "afficher_offre":
            canal = await self.obtenir_canal()
            await canal.send(embed=embed_offre(offre))
        elif genre == "afficher_document":
            await self.afficher_document(action["document"], offre)
        elif genre == "modifier_mail":
            await self.modifier_mail(action, offre)
        elif genre == "modifier_lettre":
            await self.modifier_lettre(action, offre)
        else:
            await self.remplir_champs(action, offre)

    async def recapituler(self):
        candidatures = await self.appel("GET", "/api/candidatures")
        if not candidatures:
            await self.dire("Tu n'as aucune démarche en cours.")
            return
        await self.dire(f"**Tes démarches ({len(candidatures)})**\n" + "\n".join(ligne_demarche(c) for c in candidatures))

    async def afficher_document(self, document: str, offre):
        if document == "cv":
            nom, adapte, absent, lourd = "CV.pdf", "de CV adapté", "Aucun CV n'est enregistré.", "Le CV est trop lourd pour Discord."
        else:
            nom, adapte, absent, lourd = "Lettre.pdf", "de lettre adaptée", "Aucune lettre n'est enregistrée.", "La lettre est trop lourde pour Discord."
        chemin = f"/api/profil/{document}" if offre is None else f"/api/offres/{offre['id']}/{document}.pdf"
        try:
            brut = await self.octets(chemin)
        except ErreurApi as e:
            if e.code != 404:
                raise
            await self.dire(f"Il n'y a pas encore {adapte} pour {offre['entreprise']}." if offre else absent)
            return
        if len(brut) > PIECES_MAX:
            await self.dire(lourd)
            return
        canal = await self.obtenir_canal()
        await canal.send(file=discord.File(io.BytesIO(brut), filename=nom))

    async def montrer(self, offre: dict):
        lettre, formulaire = await asyncio.gather(
            self.appel("GET", f"/api/offres/{offre['id']}/lettre"), self.appel("GET", f"/api/offres/{offre['id']}/formulaire")
        )
        if lettre.get("statut") == "prete" or formulaire.get("statut") in ("a_valider", "a_finir"):
            await self.poster_apercu(offre["id"])
            return
        canal = await self.obtenir_canal()
        await canal.send(embed=embed_carte(offre), view=self.vue(offre["id"], ("interesse", "ecarter"), lien=False))

    async def modifier_mail(self, action: dict, offre: dict):
        champs = {k: action[k] for k in ("a", "objet", "corps") if k in action}
        if "a" in champs:
            autorisee = champs["a"] == adresse_de(offre) or any(
                champs["a"] in h["texte"] for h in self.etat.d["historique"] if h["role"] == "utilisateur"
            )
            if not autorisee:
                del champs["a"]
                await self.dire("J'ignore cette adresse : donne-la-moi toi-même si tu veux l'utiliser.")
        if not champs:
            return
        _, lettre, _, candidature, parametres, profil = await self.donnees(offre["id"])
        mail = mail_courant(offre, lettre, candidature, parametres, profil)
        if mail is None:
            nom = profil.get("nom", "")
            mail = {"a": "", "objet": remplir(modele_ou(parametres.get("mail_objet"), MODELE_OBJET), offre, nom)[:200],
                    "corps": remplir(modele_ou(parametres.get("mail_corps"), MODELE_CORPS), offre, nom),
                    "cv": "adapte" if (lettre.get("cv") or "").strip() else "origine"}
        mail.update(champs)
        if not mail["a"].strip():
            await self.dire("Il me manque l'adresse du destinataire pour préparer le mail.")
            return
        await self.appel("PUT", f"/api/offres/{offre['id']}/candidature/brouillon", mail)
        await self.dire("Mail mis à jour.")
        await self.poster_apercu(offre["id"])

    async def modifier_lettre(self, action: dict, offre: dict):
        lettre = await self.appel("GET", f"/api/offres/{offre['id']}/lettre")
        if lettre.get("statut") in ("demandee", "en_cours"):
            await self.dire("La lettre est en cours d'écriture : je ne la modifie pas maintenant.")
            return
        self.etat.d.setdefault("anciennes", {}).setdefault(offre["id"], {"lettre": lettre.get("lettre", ""), "cv": lettre.get("cv", "")})
        self.etat.sauver()
        await self.appel("PUT", f"/api/offres/{offre['id']}/lettre", {"lettre": action["lettre"], "cv": lettre.get("cv", "")})
        await self.dire("Lettre mise à jour.")
        await self.poster_apercu(offre["id"])

    async def remplir_champs(self, action: dict, offre: dict):
        await self.appel("PUT", f"/api/offres/{offre['id']}/formulaire/champs", {"valeurs": action["valeurs"], "fichiers": {}})
        await self.dire("Champs mis à jour.")
        await self.poster_apercu(offre["id"])


def main():
    token = os.environ.get("DISCORD_TOKEN", "")
    user_id = os.environ.get("DISCORD_USER_ID", "").strip()
    manquantes = [nom for nom, valeur in (("DISCORD_TOKEN", token), ("DISCORD_USER_ID", user_id)) if not valeur]
    if manquantes or not user_id.isdigit():
        print(f"Configuration invalide : {', '.join(manquantes) or 'DISCORD_USER_ID doit être numérique'} (voir bot.conf)", file=sys.stderr)
        sys.exit(2)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s", stream=sys.stdout)
    for gestionnaire in logging.getLogger().handlers:
        gestionnaire.addFilter(Masque(token))
    api = Api(os.environ.get("WT_URL", "http://127.0.0.1:8000"))
    bot = Bot(api, Etat(ETAT), int(user_id), os.environ.get("APP_URL", "").strip().rstrip("/"))
    bot.run(token, log_handler=None)


if __name__ == "__main__":
    main()
