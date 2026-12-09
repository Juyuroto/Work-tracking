# Norme backend — Work-tracking

- Projet : Work-tracking, outil privé de suivi de candidatures de stage.
- Date : 2026-11-20
- Norme globale de référence : `~/.claude/knowledge/back/norme-globale-python.md`
- Statut : **proposition, à valider par Alain** (arbitrages au journal).
- Profil : **perso**. Un seul utilisateur, VM du homelab, HTTP, protégé par pfSense/VPN. Écart accepté : aucune authentification (voir `frontend.md` § 6).
- Stack : `backend/` FastAPI, Python 3.14, SQLite via `sqlite3` de la stdlib (sans ORM), `uvicorn`. Dépendances figées dans `requirements.txt`.
- Déploiement : Docker Compose ; port 8000 jamais publié, seul le front Next l'appelle côté serveur par le réseau interne. Image `python:3.14-alpine`, utilisateur `app` en uid 1000 (garde le volume `app_data`). Données dans `/data` (`DB_PATH`).
- Fichiers : `main.py` (routes et écritures), `db.py` (connexion par requête, `foreign_keys`, WAL, schéma), `data.py` (lectures), `stats.py` (dashboard), `validate.py` (listes blanches, liens http(s), dates, messages FR), `test_*.py` (unittest).
- Objectifs : code vraiment simple, zéro dépendance superflue (mêmes arbitrages que le front).

## 0. Application
Défaut conservé. Socle (§ 7, absence de détail interne au § 5, logs sans secret au § 8, § 12) non affaibli ; les écarts au socle sont listés en fin de document.

## 1. Avant d'écrire du code
- Adapté : pas de `pyproject.toml` ni de `uv` ; `requirements.txt` figé (`==`) est le seul manifeste parce qu'il existe, que l'image l'installe avec `pip` et qu'une migration n'apporte rien à un service de 5 modules.
- Défaut conservé : lire le code voisin avant d'écrire ; respecter les conventions FastAPI.

## 2. Layout
- Adapté : modules à plat dans `backend/` (pas de `src/<package>/`, pas de `tests/`) parce que c'est l'existant et que le `Dockerfile` fait `COPY *.py`. Tests `test_*.py` à côté du module testé, exclus de l'image par `.dockerignore`.
- Adapté : organisation par couche technique (`main` / `data` / `stats` / `validate` / `db`) et non par domaine, parce que 4 entités, ~800 lignes ; un dossier par domaine serait plus lourd que le code.
- Écarté : `router.py`/`schemas.py`/`models.py`/`service.py`/`config.py` par domaine parce que structure disproportionnée ; pas de `pyproject.toml`.
- Défaut conservé : pas de `utils.py`/`helpers`/`common`. Un nouveau module porte un rôle précis (`validate`, `stats`).
- Défaut conservé : `backend/` autonome, aucun import de code d'une autre partie.

## 3. Architecture
- Adapté : deux couches au lieu de trois. Lectures dans `data.py`/`stats.py` (fonctions pures de `db`), écritures et règles simples (statut → date d'envoi) dans `main.py`, validation dans `validate.py`. Pas de couche `service` ni de repository parce que SQL direct sur 4 tables.
- Défaut conservé : injection par `Depends(get_db)` ; connexion par requête, fermée en `finally`. Aucun état global mutable.
- Défaut conservé : monolithe, un seul service.
- Règle d'évolution : si `main.py` dépasse ~400 lignes, extraire les écritures dans `writes.py` (proposé au moment voulu, pas avant).

## 4. Code
- Défaut conservé : PEP 8 (`snake_case`, `PascalCase`, `UPPER_CASE`), docstring sur les helpers non évidents, commentaires « pourquoi » seulement.
- Écarté : annotations partout + mypy/pyright strict parce que dépendance d'outillage et code de 800 lignes à entrées validées à la main ; annotations là où elles servent (FastAPI : `id: str`, `status: str | None`).
- Adapté : lint/format. Pas de Ruff ni de formateur dans le dépôt (aucune dépendance de dev, pas de `pyproject.toml`) ; style = existant, lignes ≤ ~120. Voir Questions (Ruff via `uvx`, hors dépôt).
- Défaut conservé : exception métier dédiée (`ValidationError`) traduite par un handler central (`main.py`) ; aucun `except:` nu, aucune exception avalée.
- Défaut conservé : routes `def` synchrones (driver `sqlite3` bloquant) ; aucune fonction `async`. Interdit d'ajouter `async def` qui appelle `sqlite3`.
- Adapté : validation à la main dans `validate.py` (`valid_text`, `valid_id`, `valid_choice`, `valid_url`, `valid_date`…) avec corps `dict[str, Any]`, au lieu de modèles Pydantic, parce que messages FR par champ, source de vérité unique reprise par le front, et pas de duplication. Toute nouvelle entrée passe par `validate.py` : longueurs maximales, listes blanches, http(s) seulement.
- Adapté : config par `os.environ` (`DB_PATH`, défaut local) lue dans `db.py`, sans `pydantic-settings` parce qu'une seule variable. Toute nouvelle variable : lue à un seul endroit, jamais de secret en dur.

## 5. API
- Défaut conservé : REST, ressources au pluriel en anglais (`/companies`, `/contacts`, `/applications`, `/interactions`), OpenAPI généré par FastAPI.
- Écarté : préfixe `/v1` parce que un seul client (le front, même Compose, déployés ensemble).
- Écarté : `response_model` parce que les réponses sont des `dict` construits depuis `sqlite3.Row` par `data.py` (jamais d'objet ORM) ; la forme est documentée en commentaire (`data.py`). À réévaluer si un second client apparaît.
- Adapté : codes HTTP 201 (création), 204 (suppression idempotente), 400 (validation, au lieu de 422), 404, 409 (nom d'entreprise déjà pris), parce que le front lit `detail` en texte. Pas de 401/403/429 (pas d'authentification).
- Adapté : erreurs `{"detail": "<message FR>"}` au lieu de RFC 9457 parce que le front les affiche telles quelles (`toError`). Socle respecté : aucun message SQL ni trace ; `IntegrityError` traduit en messages génériques.
- Écarté : pagination, identifiants opaques UUID/ULID parce que listes courtes à un seul utilisateur, ids entiers autoincrement non secrets.
- Adapté : dates pures `AAAA-MM-JJ` (`valid_date`), `created_at`/`updated_at` en texte SQLite UTC ; `date.today()` en heure locale (`TZ=Europe/Paris` dans l'image) pour les dates métier. Pas de `datetime` Python naïf dans la logique ; si un `datetime` apparaît, il est timezone-aware.

## 6. Données
- Adapté : `sqlite3` brut, sans SQLAlchemy ni Alembic, parce que zéro dépendance et schéma de 4 tables.
- Défaut conservé : requêtes paramétrées (`?`) pour toute valeur venant de la requête. Les f-strings SQL existants (`upsert` dans `main.py`, clauses `WHERE` de `data.py`) n'assemblent que des noms de table, de colonne ou des fragments écrits dans le code, jamais une valeur de la requête ; à garder ainsi et à commenter (c'est déjà le cas dans `upsert`).
- Adapté : schéma `CREATE TABLE IF NOT EXISTS` dans `db.py`, exécuté à chaque connexion, sans migrations. Toute évolution de schéma sur la base existante (`ALTER TABLE`, nouvelle colonne) est écrite à la main, rétro-compatible, sauvegarde du volume avant ; si les évolutions se multiplient, introduire une table `schema_version` (à proposer à ce moment-là).
- Défaut conservé : transactions via `with db:` (commit avant de répondre) ; une transaction par opération, plusieurs écritures liées dans le même `with` (cf. `delete_contact`).
- Défaut conservé : contraintes en base en plus de la validation (`NOT NULL`, `UNIQUE`, `CHECK ... IN`, clés étrangères avec `ON DELETE`, `PRAGMA foreign_keys = ON` par connexion, WAL).
- Défaut conservé : pas de N+1 ; les compteurs sont des sous-requêtes dans un seul `SELECT`.

## 7. Sécurité (socle)
- Défaut conservé : pas de `pickle`/`eval`/`exec`/`subprocess`/`yaml.load` ; pas de `random` pour un secret (aucun secret).
- Défaut conservé : entrées validées (`validate.py`), liens `http(s)` uniquement (pas de `javascript:`), ids bornés (`MAX_ID`), listes blanches pour statuts et types.
- Défaut conservé : CORS non activé (aucun `CORSMiddleware`) : seul le front serveur appelle l'API.
- Écarté (écart accepté par Alain, plus faible que le socle) : BOLA/BFLA, rôles, mots de passe/Argon2id, sessions, rate limiting, parce qu'outil mono-utilisateur sans compte. Conditions : port 8000 jamais publié (`compose.yml`), app jamais exposée hors VPN.
- Défaut non respecté, à traiter : taille de requête non limitée (voir écarts).
- Défaut conservé : aucun secret dans le code, l'image ou les logs ; `.env*` hors dépôt et hors image (`.dockerignore`, `.gitignore`).
- Adapté : audit des dépendances manuel et ponctuel (voir Questions), pas de Bandit/Semgrep en CI parce qu'il n'y a pas de CI.

## 8. Exploitation
- Défaut conservé : config par l'environnement (`DB_PATH`), processus sans état (l'état est dans le volume `app_data`).
- Adapté : logs texte d'`uvicorn` sur stdout (`PYTHONUNBUFFERED=1`), rotation par le driver Docker (`json-file`, 10 Mo × 3) au lieu de JSON structuré, parce qu'un seul utilisateur et un seul conteneur. Socle : ne jamais loguer le contenu des champs (notes, e-mails, téléphones = données personnelles).
- Écarté : request ID, OpenTelemetry, métriques RED parce que un seul conteneur, pas de collecteur. Voir Questions pour `opentelemetry-api` dans `requirements.txt`.
- Adapté : `/health` unique (sans accès base) au lieu de `/livez` + `/readyz`, utilisé par le healthcheck Compose ; la base est locale, ouverte à chaque requête, et SQLite n'a pas de dépendance à attendre.
- Défaut conservé : timeout SQLite par défaut de `sqlite3` (5 s) ; aucun client HTTP sortant. Tout futur appel sortant reçoit un timeout explicite.
- Écarté : `lifespan` parce que rien à initialiser ni à fermer (connexion par requête).

## 9. Tests
- Adapté : `unittest` de la stdlib (`cd backend && python3 -m unittest`) au lieu de pytest parce que zéro dépendance ; pas de `parametrize`, on boucle avec `subTest`.
- Défaut conservé : intégration contre un vrai SQLite (`connect(":memory:")`), jamais de mock de la base. Écarté : testcontainers (pas de PostgreSQL).
- Écarté : `TestClient`/httpx (httpx n'est pas dans `requirements.txt`), Hypothesis, schemathesis, pytest-cov parce que dépendances.
- Défaut conservé : toute nouvelle fonction de `validate.py`, `data.py` ou `stats.py` arrive avec ses tests ; une règle métier ajoutée dans `main.py` est extraite dans un module testable (comme `applied_on`) ou testée par appel direct.
- Écart connu : routes, handlers et `upsert` de `main.py` sans test automatisé ; vérifiés à la main (voir § 10).

## 10. Qualité et CI
- Adapté : pas de CI. Contrôle local avant de rendre le travail : `cd backend && python3 -m unittest`, démarrage de l'app (`python3 -c "import main"` ou `docker compose build backend`), appel manuel des routes touchées.
- Défaut conservé : Conventional Commits.

## 11. Docker
- Adapté : un seul `FROM` (`python:3.14.10-alpine3.24`, épinglé), `pip install --no-cache-dir -r requirements.txt`, sans multi-stage ni `uv`, parce que simplicité et pas de compilation native.
- Défaut conservé : utilisateur non-root `app` (uid 1000, imposé par le volume existant), `PYTHONUNBUFFERED=1`, `cap_drop: [ALL]`, `no-new-privileges`, `mem_limit`, `cpus`, `.dockerignore` (`.env*`, `*.db*`, `test_*.py`, `.venv`).
- Défaut conservé : `uvicorn` sans `--reload` en production (`Dockerfile`) ; `--reload` seulement dans `Dockerfile.dev`, avec le code monté.
- Défaut à ajouter : `PYTHONDONTWRITEBYTECODE=1` dans `Dockerfile`.
- Adapté : pas de migrations séparées : le schéma est créé à la connexion (§ 6), `CREATE TABLE IF NOT EXISTS`, un seul réplica. Pas de scan Trivy (pas de CI).

## 12. Avant de rendre son travail (socle)
- Adapté : pas de ruff ni de typecheck ; obligatoires : `cd backend && python3 -m unittest` OK, checklist ci-dessous, tests/build front OK si le contrat d'API change, liste des règles non respectées avec la raison.

## Checklist vérifiable
- [ ] `cd backend && python3 -m unittest` passe.
- [ ] `docker compose build backend` passe.
- [ ] `requirements.txt` : seules les dépendances approuvées, versions figées `==`.
- [ ] `grep -nE "async def|except:|eval\(|exec\(|pickle|shell=True|import random" backend/*.py` : aucun résultat.
- [ ] Tout SQL contenant une valeur de la requête utilise `?` ; `grep -n 'execute(f' backend/*.py` : seulement `upsert`, avec noms venant du code.
- [ ] Toute entrée de route passe par une fonction de `validate.py` ; aucun `b.get(...)` brut écrit en base.
- [ ] Toute nouvelle route : codes HTTP exacts, `detail` en texte FR, aucun message SQL/trace dans la réponse.
- [ ] Aucun port publié pour `backend` dans `compose.yml` ; aucun `CORSMiddleware`.
- [ ] `PRAGMA foreign_keys = ON` toujours dans `connect()`.
- [ ] Aucun secret, `.env`, IP ou hostname réel dans le dépôt ; aucun log de contenu de champ.
- [ ] `Dockerfile` : utilisateur non-root, pas de `--reload`.
- [ ] Nouvelle logique avec tests `test_*.py` ; style conforme à l'existant.
- [ ] Contrat d'API modifié : `frontend/src/lib/api.js` et `actions.js` revus.

## Écarts connus au socle (acceptés ou à traiter)
1. Pas d'authentification, BOLA/BFLA, rate limiting (§ 7) : accepté par Alain, conditionné au réseau interne et au VPN.
2. Taille de requête non limitée (§ 7) : à traiter (voir Questions).
3. Pas de journalisation structurée ni de request ID (§ 8) : accepté, un seul conteneur.
4. Routes de `main.py` sans test automatisé (§ 9) : accepté tant que httpx n'est pas autorisé.

## Journal des décisions
| Date | Décision | Raison |
|---|---|---|
| 2026-11-20 | Proposition initiale de la norme (profil perso) | Pas de norme backend existante (§ 0.2) |
| 2026-11-20 | `requirements.txt` + `pip`, pas de `pyproject.toml`/`uv` | Existant, zéro outillage |
| 2026-11-20 | Modules à plat, deux couches (`main`/`data`) | Existant, 800 lignes |
| 2026-11-20 | `sqlite3` sans ORM ni Alembic ; schéma créé à la connexion | Zéro dépendance |
| 2026-11-20 | Validation à la main (`validate.py`), pas de Pydantic par route | Messages FR, source de vérité unique |
| 2026-11-20 | `{"detail": "..."}` et 400 au lieu de RFC 9457 / 422 ; pas de `/v1`, pagination, `response_model` | Un seul client |
| 2026-11-20 | `unittest`, pas de pytest/TestClient/mypy/Ruff dans le dépôt | Zéro dépendance |
| 2026-11-20 | Pas d'authentification | Écart accepté : mono-utilisateur derrière VPN |
