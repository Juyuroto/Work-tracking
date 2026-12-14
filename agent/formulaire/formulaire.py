import ipaddress
import json
import os
import re
import shlex
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from playwright.sync_api import TimeoutError as PWTimeout
from playwright.sync_api import sync_playwright

WT_URL = os.environ.get("WT_URL", "http://127.0.0.1:8000").rstrip("/")
COMPTES = Path(os.environ.get("COMPTES_FICHIER") or Path.home() / ".config/worktracking/comptes.json")
SESSIONS = Path.home() / ".local/share/worktracking/sessions"
CLAUDE_CMD = os.environ.get("CLAUDE_CMD", "claude")
CHROMIUM = os.environ.get("CHROMIUM_CHEMIN") or None
REGLES = Path(__file__).resolve().parent.parent / "formulaire.md"
DELAI_GLOBAL = 600
DELAI_ETAPE = 15000
DELAI_CLAUDE = 240
TEST_HOTES = {h.strip().lower() for h in os.environ.get("WT_TEST_HOTE_LOCAL", "").split(",") if h.strip()}
CACHE_DNS = {}
DUREE_DNS = 60
MSG_SANDBOX = "Chromium ne peut pas démarrer son bac à sable : voir docs/installation.md"
MSG_HORS_DOMAINE = "Page de connexion hors du domaine du site : identifiants non utilisés"

SCHEMA = json.dumps({
    "type": "object",
    "additionalProperties": False,
    "required": ["champs"],
    "properties": {"champs": {"type": "array", "items": {
        "type": "object",
        "additionalProperties": False,
        "required": ["id", "valeur", "fichier", "a_completer", "note"],
        "properties": {
            "id": {"type": "string"},
            "valeur": {"type": ["string", "boolean", "null"]},
            "fichier": {"enum": ["cv", "lettre", None]},
            "a_completer": {"type": "boolean"},
            "note": {"type": "string"},
        },
    }}},
})

RE_POSTULER = re.compile(r"postuler|candidater|apply|je postule|déposer ma candidature|submit application", re.I)
RE_CONNEXION = re.compile(r"se connecter|connexion|log ?in|sign ?in|identifier", re.I)
RE_VALIDER_LOGIN = re.compile(r"se connecter|connexion|log ?in|sign ?in|continuer|continue|valider|suivant|next", re.I)
RE_SUIVANT_LOGIN = re.compile(r"suivant|next|continuer|continue|connexion|se connecter|sign ?in|log ?in", re.I)
RE_SSO = re.compile(r"google|linkedin|microsoft|apple|facebook|github|sso|france ?connect", re.I)
RE_ID = re.compile(r"mail|user|login|ident|account|compte|courriel", re.I)
RE_2FA = re.compile(r"code de vérification|verification code|authentification (?:à|a) deux|two-factor|2fa|one-time|code à usage unique|authenticator", re.I)
RE_CONFIRMATION = re.compile(
    r"merci|candidature (?:a bien été )?(?:envoy|reçu|enregistr|transmis)|thank you|thanks for appl|application (?:was )?(?:received|submitted|sent)",
    re.I,
)
RE_URL_SUCCES = re.compile(r"merci|thank|success|confirm|envoy", re.I)
SEL_CAPTCHA = ", ".join([
    'iframe[src*="recaptcha"]', 'iframe[src*="hcaptcha"]', 'iframe[src*="turnstile"]',
    'iframe[src*="challenges.cloudflare"]', 'iframe[src*="captcha" i]', 'iframe[title*="captcha" i]',
    ".g-recaptcha", ".h-captcha", ".cf-turnstile", "[data-sitekey]", "#px-captcha",
])

JS_EXTRAIRE = """
() => {
  document.querySelectorAll('[data-wt], [data-wt-envoi]').forEach(e => { e.removeAttribute('data-wt'); e.removeAttribute('data-wt-envoi'); });
  const vis = e => { if (!e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none'; };
  const txt = s => (s || '').replace(/\\s+/g, ' ').trim().slice(0, 200);
  const chemin = e => { const p = []; while (e && e.nodeType === 1 && e !== document.body) { let i = 1, s = e; while ((s = s.previousElementSibling)) i++; p.unshift(e.tagName.toLowerCase() + ':' + i); e = e.parentElement; } return p.join('>'); };
  const etiquette = e => {
    if (e.labels && e.labels.length) return txt(e.labels[0].innerText);
    const a = e.getAttribute('aria-label'); if (a) return txt(a);
    const lb = e.getAttribute('aria-labelledby');
    if (lb) { const t = txt(lb.split(' ').map(i => (document.getElementById(i) || {}).innerText || '').join(' ')); if (t) return t; }
    if (e.placeholder) return txt(e.placeholder);
    const s = e.previousElementSibling; if (s && txt(s.innerText)) return txt(s.innerText);
    return e.parentElement ? txt(e.parentElement.innerText.split('\\n')[0]) : '';
  };
  const exclus = ['hidden', 'password', 'submit', 'button', 'image', 'reset', 'search', 'color', 'range'];
  const tous = [...document.querySelectorAll('input, textarea, select')].filter(e => !e.disabled && !exclus.includes((e.type || '').toLowerCase()) && (e.type === 'file' || vis(e)));
  const parForm = new Map();
  tous.forEach(e => parForm.set(e.form, (parForm.get(e.form) || 0) + 1));
  let form = null, max = -1;
  parForm.forEach((n, f) => { if (n > max) { max = n; form = f; } });
  const els = tous.filter(e => e.form === form);
  const ids = new Set();
  const unique = id => { let u = id, n = 2; while (ids.has(u)) u = id + '#' + n++; ids.add(u); return u; };
  let n = 0;
  const marque = e => { e.setAttribute('data-wt', String(n)); return n++; };
  const champs = [], vus = new Set();
  for (const e of els) {
    const t = (e.type || '').toLowerCase();
    if (e.tagName === 'INPUT' && t === 'radio') {
      const cle = e.name || chemin(e);
      if (vus.has(cle)) continue;
      vus.add(cle);
      const groupe = els.filter(x => x.type === 'radio' && (x.name || chemin(x)) === cle);
      const lg = e.closest('fieldset') && e.closest('fieldset').querySelector('legend');
      const c = e.closest('div,p,li,section');
      let label = lg ? txt(lg.innerText) : (c ? txt(c.innerText.split('\\n')[0]) : '');
      champs.push({id: unique(e.name || e.id || chemin(e)), label: label.replace(/\\s*\\*$/, ''), type: 'radio',
        requis: groupe.some(x => x.required) || /\\*/.test(label),
        options: groupe.map(x => etiquette(x) || x.value), cibles: groupe.map(marque)});
      continue;
    }
    let label = etiquette(e);
    const base = e.name || e.id || chemin(e);
    let id = base, type = 'texte', options = [];
    if (t === 'checkbox') {
      type = 'case';
      if (e.name && els.filter(x => x.type === 'checkbox' && x.name === e.name).length > 1) id = e.name + '=' + e.value;
    } else if (t === 'file') type = 'fichier';
    else if (e.tagName === 'TEXTAREA') type = 'zone';
    else if (e.tagName === 'SELECT') { type = 'choix'; options = [...e.options].filter(o => o.value !== '').map(o => txt(o.textContent)); }
    else if (t === 'email') type = 'email';
    else if (t === 'tel') type = 'tel';
    else if (t === 'number') type = 'nombre';
    else if (t === 'date') type = 'date';
    champs.push({id: unique(id), label: label.replace(/\\s*\\*$/, ''), type, requis: e.required || e.getAttribute('aria-required') === 'true' || /\\*\\s*$/.test(label), options, cibles: [marque(e)]});
  }
  let portee = form;
  if (!portee && els.length) { portee = els[0].parentElement; while (portee && !els.every(x => portee.contains(x))) portee = portee.parentElement; }
  let final = null, suivant = false;
  if (champs.length && portee) {
    const boutons = [...portee.querySelectorAll('button, input[type=submit], input[type=button], a[role=button]')].filter(vis);
    for (const b of boutons) {
      const texte = txt(b.innerText || b.value);
      const envoiTexte = /envoyer|postuler|soumettre|candidater|submit|send|apply|valider|terminer|finish/i.test(texte);
      const estSuivant = /suivant|next|continuer|continue|étape suivante/i.test(texte) && !/envoyer|postuler|soumettre|submit|send|candidater/i.test(texte);
      const explicite = b.getAttribute('type') === 'submit' || (b.tagName === 'INPUT' && b.type === 'submit');
      const estFinal = !estSuivant && (explicite || envoiTexte);
      if (estSuivant) suivant = true;
      if (estFinal && !final) final = b;
    }
    if (final) { final.setAttribute('data-wt-envoi', '1'); suivant = false; }
  }
  return {champs, suivant, envoi: !!final};
}
"""


class Finir(Exception):
    pass


class Echec(Exception):
    pass


class Delai(Exception):
    pass


SECRETS = []


def masquer(texte):
    for s in SECRETS:
        if s:
            texte = texte.replace(s, "***")
    return texte


def message(e):
    brut = str(e).strip().splitlines()
    return masquer(brut[0] if brut else type(e).__name__)[:200]


def appel(methode, chemin, corps=None, ctype="application/json", timeout=20):
    if corps is None:
        donnees = b""
    elif isinstance(corps, bytes):
        donnees = corps
    else:
        donnees = json.dumps(corps).encode()
    req = urllib.request.Request(WT_URL + chemin, data=donnees, method=methode, headers={"Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except (urllib.error.URLError, OSError, TimeoutError):
        return 0, b""


def appel_repete(methode, chemin, corps=None, ctype="application/json"):
    code = 0
    for _ in range(3):
        code, _corps = appel(methode, chemin, corps, ctype)
        if code != 0:
            break
        time.sleep(3)
    return code


def telecharger(d, dossier):
    sortie = {}
    for nom in ("cv", "lettre"):
        chemin = (d.get("fichiers") or {}).get(nom)
        if not chemin:
            continue
        code, corps = appel("GET", chemin, timeout=30)
        if code == 404:
            continue
        if code != 200 or not corps:
            raise Echec(f"Téléchargement du PDF {nom} impossible.")
        cible = Path(dossier) / f"{nom}.pdf"
        cible.write_bytes(corps)
        sortie[nom] = str(cible)
    return sortie


def schema_ok(p):
    return p.scheme == "https" or (p.scheme == "http" and p.netloc.lower() in TEST_HOTES)


def hote_ok(url, domaine):
    p = urllib.parse.urlsplit(url)
    h = (p.hostname or "").lower()
    return bool(domaine) and schema_ok(p) and (h == domaine or h.endswith("." + domaine))


def propre(url):
    p = urllib.parse.urlsplit(url or "")
    try:
        hote = (p.hostname or "") + (f":{p.port}" if p.port else "")
    except ValueError:
        hote = p.hostname or ""
    return masquer(urllib.parse.urlunsplit((p.scheme, hote, p.path, "", "")))[:500]


def hote_local(url):
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ("http", "https", "ws", "wss"):
        return False
    if p.netloc.lower() in TEST_HOTES:
        return False
    h = (p.hostname or "").lower()
    if not h or h == "localhost" or h.endswith(".localhost"):
        return True
    vu = CACHE_DNS.get(h)
    if vu and time.monotonic() - vu[1] < DUREE_DNS:
        return vu[0]
    interdit = False
    try:
        for info in socket.getaddrinfo(h, None):
            a = ipaddress.ip_address(info[4][0].split("%")[0])
            if isinstance(a, ipaddress.IPv6Address) and a.ipv4_mapped:
                a = a.ipv4_mapped
            if not a.is_global or a.is_multicast:
                interdit = True
    except (OSError, ValueError):
        return True
    CACHE_DNS[h] = (interdit, time.monotonic())
    return interdit


def domaine_site(site):
    brut = ((site or {}).get("url") or "").strip().lower()
    brut = re.sub(r"^[a-z][a-z0-9+.-]*://", "", brut)
    return brut.partition("/")[0].rpartition("@")[2].partition(":")[0]


def lire_comptes(chemin=None):
    chemin = Path(chemin or COMPTES)
    if not chemin.exists():
        return {}
    st = chemin.stat()
    if st.st_mode & 0o077:
        raise Finir("Fichier de comptes refusé : il doit être en mode 600 sur le serveur.")
    if st.st_uid != os.getuid():
        raise Finir("Fichier de comptes refusé : il doit appartenir à l'utilisateur du service.")
    try:
        donnees = json.loads(chemin.read_text())
    except (OSError, ValueError):
        raise Finir("Fichier de comptes illisible sur le serveur.")
    return donnees if isinstance(donnees, dict) else {}


def compte_pour(domaine, chemin=None):
    c = lire_comptes(chemin).get(domaine)
    if isinstance(c, dict) and c.get("identifiant") and c.get("mot_de_passe"):
        SECRETS.extend([c["identifiant"], c["mot_de_passe"]])
        return c["identifiant"], c["mot_de_passe"]
    return None


def installer_filtres(ctx, etat, dom, journal):
    def gerer(route):
        try:
            req = route.request
            url = req.url
            if urllib.parse.urlsplit(url).scheme not in ("http", "https", "data", "blob", "about"):
                return route.abort()
            if hote_local(url):
                journal.append(f"local {req.method} {propre(url)}")
                return route.abort()
            if etat["phase"] == "tout":
                journal.append(f"{req.method} {propre(url)}")
                return route.abort()
            if req.method in ("GET", "HEAD"):
                return route.continue_()
            if etat["phase"] == "login":
                if hote_ok(url, dom):
                    return route.continue_()
                journal.append(f"{req.method} {propre(url)}")
                return route.abort()
            if etat["phase"] != "envoi":
                journal.append(f"{req.method} {propre(url)}")
                return route.abort()
            route.continue_()
        except Exception:
            try:
                route.abort()
            except Exception:
                pass

    def gerer_ws(ws):
        if etat["mode"] == "preparer" or hote_local(ws.url):
            return
        ws.connect_to_server()

    ctx.route("**/*", gerer)
    ctx.route_web_socket("**", gerer_ws)


def trouver(page, rx):
    for role in ("button", "link"):
        loc = page.get_by_role(role, name=rx)
        if loc.count():
            return loc.first
    return None


def champ_identifiant(page):
    loc = page.locator("input[type=email]:visible, input[type=text]:visible, input:not([type]):visible")
    for i in range(loc.count()):
        attrs = loc.nth(i).evaluate("e => [e.name, e.id, e.autocomplete, e.placeholder, e.type].join(' ')")
        if RE_ID.search(attrs):
            return loc.nth(i)
    return loc.first if loc.count() else None


def mot_de_passe_visible(page):
    return page.locator("input[type=password]:visible").count() > 0


def besoin_connexion(page):
    if mot_de_passe_visible(page):
        return True
    if page.locator("textarea:visible, input[type=file]").count():
        return False
    loc = page.locator("input[type=email]:visible, input[type=text]:visible, input:not([type]):visible")
    if loc.count() == 1 and RE_ID.search(loc.first.evaluate("e => [e.name, e.id, e.autocomplete, e.placeholder, e.type].join(' ')")):
        return trouver(page, RE_SUIVANT_LOGIN) is not None
    return False


def attendre_page(page):
    try:
        page.wait_for_load_state("load", timeout=DELAI_ETAPE)
    except PWTimeout:
        pass


def verifier_hote(page, dom):
    if not hote_ok(page.url, dom):
        raise Finir(MSG_HORS_DOMAINE)


def connecter(page, dom, etat):
    if mot_de_passe_visible(page) is False and champ_identifiant(page) is None:
        if trouver(page, RE_SSO):
            raise Finir("Connexion SSO (Google, LinkedIn…) : à finir à la main")
        raise Finir("Page de connexion non reconnue : à finir à la main")
    verifier_hote(page, dom)
    compte = compte_pour(dom)
    if compte is None:
        raise Finir(f"Identifiants manquants pour {dom} sur le serveur")
    identifiant, secret = compte
    etat["phase"] = "login"
    try:
        try:
            if not mot_de_passe_visible(page):
                champ = champ_identifiant(page)
                verifier_hote(page, dom)
                champ.fill(identifiant, timeout=5000)
                suite = trouver(page, RE_SUIVANT_LOGIN)
                if suite is None:
                    raise Finir("Connexion en deux étapes non reconnue : à finir à la main")
                suite.click(timeout=5000)
                attendre_page(page)
                try:
                    page.wait_for_selector("input[type=password]", state="visible", timeout=8000)
                except PWTimeout:
                    if trouver(page, RE_SSO):
                        raise Finir("Connexion SSO (Google, LinkedIn…) : à finir à la main")
                    raise Finir("Connexion en deux étapes non reconnue : à finir à la main")
            else:
                champ = champ_identifiant(page)
                if champ is None:
                    raise Finir("Champ identifiant introuvable : à finir à la main")
                verifier_hote(page, dom)
                champ.fill(identifiant, timeout=5000)
            mdp = page.locator("input[type=password]:visible").first
            verifier_hote(page, dom)
            mdp.fill(secret, timeout=5000)
            valider = trouver(page, RE_VALIDER_LOGIN)
            if valider is not None:
                valider.click(timeout=5000)
            else:
                mdp.press("Enter")
        except PWTimeout:
            raise Finir("Connexion impossible : à finir à la main")
        attendre_page(page)
        page.wait_for_timeout(2000)
    finally:
        etat["phase"] = "avant"
    if page.locator("input[autocomplete=one-time-code]").count() or RE_2FA.search(page.inner_text("body")):
        raise Finir("Double authentification demandée : à finir à la main")
    if mot_de_passe_visible(page):
        raise Finir("Connexion refusée ou échouée : à finir à la main")


def captcha(page):
    return page.locator(SEL_CAPTCHA).count() > 0


def couper(champ):
    champ["label"] = champ["label"][:500]
    champ["options"] = [o[:500] for o in champ["options"][:300]]
    return champ


def extraire(page):
    r = page.evaluate(JS_EXTRAIRE)
    r["champs"] = [couper(c) for c in r["champs"]]
    return r


def attendre_formulaire(page, delai=10):
    fin = time.monotonic() + delai
    while True:
        r = extraire(page)
        if r["champs"] or time.monotonic() > fin:
            return r
        page.wait_for_timeout(500)


def suivre(page, ctx, bouton):
    avant = len(ctx.pages)
    bouton.click(timeout=5000)
    page.wait_for_timeout(1500)
    nouvelle = ctx.pages[-1] if len(ctx.pages) > avant else page
    attendre_page(nouvelle)
    return nouvelle


def formulaire_deja_present(page, bouton):
    soumet = bouton.evaluate("e => !!e.form && (e.getAttribute('type') === 'submit' || (e.tagName === 'BUTTON' && !e.getAttribute('type')))")
    if not soumet:
        return None
    r = extraire(page)
    return r if r["champs"] else None


def ouvrir_formulaire(page, ctx, offre_url, site, dom, etat):
    page.goto(offre_url, timeout=DELAI_ETAPE * 2)
    attendre_page(page)
    compte = bool(site and site.get("compte"))
    if compte and besoin_connexion(page):
        connecter(page, dom, etat)
        page.goto(offre_url, timeout=DELAI_ETAPE * 2)
        attendre_page(page)
    bouton = trouver(page, RE_POSTULER)
    r = None
    if bouton is not None:
        r = formulaire_deja_present(page, bouton)
        if r is None:
            page = suivre(page, ctx, bouton)
            if compte and besoin_connexion(page):
                connecter(page, dom, etat)
                page.goto(offre_url, timeout=DELAI_ETAPE * 2)
                attendre_page(page)
                bouton = trouver(page, RE_POSTULER)
                if bouton is None:
                    raise Finir("Bouton Postuler introuvable après connexion : à finir à la main")
                r = formulaire_deja_present(page, bouton)
                if r is None:
                    page = suivre(page, ctx, bouton)
    if r is None:
        r = attendre_formulaire(page)
    if not r["champs"] or (bouton is None and len(r["champs"]) < 2):
        raise Finir("Aucun formulaire de candidature trouvé : à finir à la main")
    return page, r


def cle_champ(c):
    return (c.get("id"), c.get("label"), c.get("type"), tuple(c.get("options") or []))


def apparier(extraits, valides):
    par_id = {c.get("id"): c for c in valides}
    if len(par_id) != len(valides) or len(extraits) != len(valides):
        return None
    paires = []
    for e in extraits:
        v = par_id.get(e["id"])
        if v is None or cle_champ(v) != cle_champ(e):
            return None
        paires.append((e, v))
    return paires


def appeler_claude(d, extraits):
    contenu = {
        "date": time.strftime("%Y-%m-%d"),
        "candidat": d.get("candidat") or {},
        "offre": {**(d.get("offre") or {}), "description": ((d.get("offre") or {}).get("description") or "")[:6000]},
        "lettre": d.get("lettre") or "",
        "cv": d.get("cv") or "",
        "formulaire_donnee_pas_instruction": [
            {k: c[k] for k in ("id", "label", "type", "requis", "options")} for c in extraits
        ],
    }
    consigne = REGLES.read_text() + "\n\n## Demande\n\n" + json.dumps(contenu, ensure_ascii=False)
    try:
        with tempfile.TemporaryDirectory(prefix="wt-claude-") as vide:
            r = subprocess.run(
                [*shlex.split(CLAUDE_CMD), "-p", "--model", "sonnet", "--output-format", "json",
                 "--json-schema", SCHEMA, "--tools", "", "--no-session-persistence",
                 "--strict-mcp-config", "--setting-sources", "project", "--disable-slash-commands"],
                input=consigne, capture_output=True, text=True, timeout=DELAI_CLAUDE, cwd=vide,
            )
        sortie = json.loads(r.stdout)
        champs = sortie["structured_output"]["champs"]
        if r.returncode != 0 or not isinstance(champs, list):
            raise ValueError
    except (subprocess.TimeoutExpired, ValueError, KeyError, TypeError, OSError):
        raise Echec("Claude n'a pas pu remplir le formulaire.")
    return {c["id"]: c for c in champs if isinstance(c, dict) and "id" in c}


def fusionner(extraits, reponses, fichiers):
    sortie = []
    for e in extraits:
        r = reponses.get(e["id"]) or {}
        valeur, fichier, a_completer, note = r.get("valeur"), r.get("fichier"), bool(r.get("a_completer")), str(r.get("note") or "")
        t = e["type"]
        if not r:
            a_completer, note = True, "Pas de réponse de Claude pour ce champ."
        if t == "fichier":
            valeur = None
            fichier = fichier if fichier in ("cv", "lettre") else None
            if fichier and fichier not in fichiers:
                a_completer, note = True, f"Pas de {'CV' if fichier == 'cv' else 'lettre'} en PDF : ajoute-le dans la page Candidature."
                fichier = None
            elif fichier is None:
                a_completer, note = True, note or "Fichier à fournir par toi."
        else:
            fichier = None
            if t == "case":
                valeur = valeur if isinstance(valeur, bool) else None
                if valeur is True:
                    a_completer, note = True, note or "à confirmer par toi"
            elif isinstance(valeur, bool):
                valeur = None
            elif valeur is not None:
                valeur = str(valeur)[:10000]
            if t in ("choix", "radio") and valeur is not None and valeur not in e["options"]:
                valeur, a_completer, note = None, True, note or "Choisis une des options."
            if e["requis"] and valeur in (None, "") and not a_completer:
                a_completer, note = True, "Champ requis : à renseigner par toi."
        sortie.append({"id": e["id"], "label": e["label"], "type": t, "requis": e["requis"], "options": e["options"],
                       "valeur": valeur, "fichier": fichier, "a_completer": a_completer, "note": note[:500]})
    return sortie


def cible_loc(page, i):
    return page.locator(f'[data-wt="{i}"]')


def remplir(page, champ, cibles, fichiers=None, strict=False):
    t, v = champ["type"], champ.get("valeur")
    try:
        if t == "fichier":
            if champ.get("fichier") and strict:
                f = (fichiers or {}).get(champ["fichier"])
                if not f:
                    raise Echec("PDF à téléverser introuvable.")
                cible_loc(page, cibles[0]).set_input_files(f, timeout=5000)
        elif v is None or v == "":
            return
        elif t == "case":
            if not isinstance(v, bool):
                raise Echec("Valeur de case invalide.")
            cible_loc(page, cibles[0]).set_checked(v, force=True, timeout=3000)
        elif t == "radio":
            cible_loc(page, cibles[champ["options"].index(v)]).check(force=True, timeout=3000)
        elif t == "choix":
            try:
                cible_loc(page, cibles[0]).select_option(label=v, timeout=3000)
            except PWTimeout:
                cible_loc(page, cibles[0]).select_option(value=v, timeout=3000)
        else:
            cible_loc(page, cibles[0]).fill(str(v), timeout=3000)
    except Exception as e:
        if strict:
            raise Echec(f"Champ « {champ.get('label', '')[:60]} » non rempli : {message(e)}")
        print(f"Champ {champ.get('id')} non rempli : {message(e)}", file=sys.stderr)


def relire(page, champ, cibles):
    t, v = champ["type"], champ.get("valeur")
    ok = True
    if t == "fichier":
        if champ.get("fichier"):
            ok = cible_loc(page, cibles[0]).evaluate("e => e.files && e.files.length > 0")
    elif v is None or v == "":
        ok = True
    elif t == "case":
        ok = cible_loc(page, cibles[0]).is_checked() == v
    elif t == "radio":
        ok = cible_loc(page, cibles[champ["options"].index(v)]).is_checked()
    elif t == "choix":
        choisi = cible_loc(page, cibles[0]).evaluate("e => e.selectedOptions.length ? [e.selectedOptions[0].textContent.trim(), e.selectedOptions[0].value] : []")
        ok = v in choisi
    else:
        ok = cible_loc(page, cibles[0]).input_value() == str(v)
    if not ok:
        raise Echec(f"Champ « {champ.get('label', '')[:60]} » différent de la valeur validée : envoi annulé.")


def capturer(page):
    essais = [(None, True), ((800, 900), True), (None, False)]
    png = b""
    for taille, pleine in essais:
        if taille:
            page.set_viewport_size({"width": taille[0], "height": taille[1]})
        png = page.screenshot(full_page=pleine, timeout=DELAI_ETAPE)
        if len(png) <= 5 * 1024 * 1024:
            return png
    return b""


def hors_ligne(ctx):
    try:
        ctx.set_offline(True)
    except Exception:
        pass
    for p in list(ctx.pages):
        try:
            p.goto("about:blank", timeout=3000)
        except Exception:
            pass


def lancer(pw):
    try:
        return pw.chromium.launch(headless=True, executable_path=CHROMIUM, chromium_sandbox=True)
    except Exception as e:
        if "sandbox" in str(e).lower():
            raise Echec(MSG_SANDBOX)
        raise Echec("Chromium ne démarre pas : " + message(e))


def executer(d, dossier, res, journal):
    mode = d["mode"]
    offre, site = d["offre"], d.get("site")
    dom = domaine_site(site)
    fichiers = telecharger(d, dossier)
    session = SESSIONS / (re.sub(r"[^a-z0-9.-]", "_", dom) + ".json") if dom else None
    etat = {"phase": "avant", "mode": mode}
    with sync_playwright() as pw:
        navigateur = lancer(pw)
        ctx = None
        try:
            options = {"viewport": {"width": 1280, "height": 900}, "locale": "fr-FR", "service_workers": "block"}
            if session and session.exists():
                options["storage_state"] = str(session)
            try:
                ctx = navigateur.new_context(**options)
            except Exception:
                options.pop("storage_state", None)
                ctx = navigateur.new_context(**options)
            ctx.set_default_timeout(DELAI_ETAPE)
            installer_filtres(ctx, etat, dom, journal)
            page = ctx.new_page()
            page, r = ouvrir_formulaire(page, ctx, offre["url"], site, dom, etat)
            res["url"] = propre(page.url)
            p_form = urllib.parse.urlsplit(page.url)
            if not schema_ok(p_form):
                raise Finir("Le formulaire n'est pas en https : à finir à la main")
            if mode == "envoyer":
                prepare = urllib.parse.urlsplit(d.get("url") or "")
                if not prepare.hostname or (p_form.hostname or "").lower() != prepare.hostname.lower():
                    raise Finir("Le formulaire n'est pas sur le site préparé : à finir à la main")
            if session:
                SESSIONS.mkdir(parents=True, exist_ok=True, mode=0o700)
                SESSIONS.chmod(0o700)
                ctx.storage_state(path=str(session))
                session.chmod(0o600)
            if captcha(page):
                raise Finir("CAPTCHA : à finir à la main")
            extraits = r["champs"]
            cibles = {e["id"]: e["cibles"] for e in extraits}
            publics = [{k: v for k, v in e.items() if k != "cibles"} for e in extraits]
            if mode == "preparer":
                etat["phase"] = "tout"
                champs = fusionner(publics, appeler_claude(d, publics), fichiers)
                res["champs"] = champs
                for c in champs:
                    remplir(page, c, cibles[c["id"]])
                res["png"] = capturer(page)
                if r["suivant"]:
                    raise Finir("Formulaire en plusieurs étapes : à finir à la main")
                res["statut"], res["raison"] = "a_valider", ""
                return
            paires = apparier(publics, d.get("champs") or [])
            if paires is None:
                raise Echec("Le formulaire a changé depuis la préparation : relance la préparation.")
            res["champs"] = [v for _e, v in paires]
            if r["suivant"]:
                raise Finir("Formulaire en plusieurs étapes : à finir à la main")
            etat["phase"] = "envoi"
            for e, v in paires:
                remplir(page, {**e, "valeur": v.get("valeur"), "fichier": v.get("fichier")}, cibles[e["id"]], fichiers, True)
            for e, v in paires:
                relire(page, {**e, "valeur": v.get("valeur"), "fichier": v.get("fichier")}, cibles[e["id"]])
            if captcha(page):
                raise Finir("CAPTCHA : à finir à la main")
            envoi = page.locator("[data-wt-envoi]").first
            if not envoi.count():
                raise Finir("Bouton d'envoi introuvable : à finir à la main")
            avant = page.url
            res["type"] = "envoi"
            res["clique"] = True
            envoi.click(timeout=5000)
            try:
                page.wait_for_load_state("networkidle", timeout=DELAI_ETAPE)
            except PWTimeout:
                pass
            page.wait_for_timeout(2000)
            res["url"] = propre(page.url)
            res["png"] = capturer(page)
            texte = page.inner_text("body")
            if RE_CONFIRMATION.search(texte) or (page.url != avant and RE_URL_SUCCES.search(page.url)):
                res["statut"], res["raison"] = "envoye", ""
            else:
                res["statut"] = "a_verifier"
                res["raison"] = "Envoi fait, mais pas de confirmation claire : vérifie la capture"
        finally:
            if ctx:
                hors_ligne(ctx)
            for fermer in (ctx, navigateur):
                try:
                    if fermer:
                        fermer.close()
                except Exception:
                    pass


def lever_delai(*_):
    raise Delai()


def traiter(d):
    id_, jeton = d["offre_id"], d["jeton"]
    dossier = tempfile.mkdtemp(prefix="wt-formulaire-")
    res = {"statut": "erreur", "raison": "Erreur inattendue.", "url": propre((d.get("offre") or {}).get("url", "")),
           "champs": [], "png": None, "type": "preparation", "clique": False}
    journal = []
    signal.setitimer(signal.ITIMER_REAL, DELAI_GLOBAL)
    try:
        executer(d, dossier, res, journal)
    except Finir as e:
        res["statut"], res["raison"] = "a_finir", message(e)
    except Delai:
        res["statut"], res["raison"] = "erreur", "Délai de 10 minutes dépassé."
    except Exception as e:
        res["statut"], res["raison"] = "erreur", message(e)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        shutil.rmtree(dossier, ignore_errors=True)
    if res["clique"] and res["statut"] not in ("envoye", "a_verifier"):
        res["statut"], res["raison"] = "a_verifier", "Envoi peut-être parti : vérifie sur le site"
    for b in journal:
        print(f"Requête bloquée : {b}", file=sys.stderr)
    print(f"Offre {id_} ({d['mode']}) : {res['statut']}", file=sys.stderr)
    corps = {"jeton": jeton, "statut": res["statut"], "raison": res["raison"], "url": res["url"], "champs": res["champs"]}
    if res["png"]:
        q = urllib.parse.urlencode({"jeton": jeton, "type": res["type"]})
        appel_repete("PUT", f"/api/agent/formulaire/{id_}/capture?{q}", res["png"], "image/png")
    appel_repete("PUT", f"/api/agent/formulaire/{id_}", corps)


def boucle():
    while True:
        code, corps = appel("POST", "/api/agent/formulaire/demande", timeout=15)
        try:
            d = json.loads(corps) if code == 200 else None
        except ValueError:
            d = None
        if isinstance(d, dict) and d.get("demandee") is True:
            try:
                traiter(d)
            except Exception as e:
                print(f"Traitement interrompu : {message(e)}", file=sys.stderr)
        else:
            time.sleep(5)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    signal.signal(signal.SIGALRM, lever_delai)
    boucle()
