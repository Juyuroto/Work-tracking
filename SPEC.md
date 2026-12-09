# SPEC — Work-tracking v2 : cockpit stage & alternance co-piloté par Claude

## 0. Contexte et règles de travail

Work-tracking v1 (FastAPI + SQLite + Next.js JS) suit mes candidatures. On le **réécrit entièrement** sur une stack plus robuste et on y ajoute un agent Claude qui fait la veille des offres.

Règles pour le Claude qui code :
- Travailler sur la branche **`v2`** du repo `Juyuroto/Work-tracking`. Ne jamais pousser sur `main`. Ouvrir une PR `v2 → main` quand la V1 est finie.
- La v1 reste en production sur la VM 107 jusqu'à la bascule. **Ne jamais se connecter à la VM 107 ni à sa base.**
- Commits petits et fréquents, poussés régulièrement. Tenir `HANDOFF.md` à jour (fait / reste / décisions).
- Chaque étape doit passer `make test` et `make lint` avant de passer à la suivante.
- En cas de doute sur un choix produit : noter la question dans `HANDOFF.md`, prendre l'option la plus simple et continuer.

## 1. Stack

| Couche | Choix |
|---|---|
| Base | PostgreSQL (dernière majeure stable), extensions `pg_trgm`, `citext` |
| Migrations | `goose` (SQL), appliquées au démarrage de l'API |
| Backend | Go (dernière stable), `chi`, `pgx/v5`, `sqlc` |
| Contrat | `openapi/openapi.yaml` = source unique. `oapi-codegen` (serveur Go + client Go du CLI), `openapi-typescript` + `openapi-fetch` (front) |
| Front | Next.js (App Router) en **TypeScript strict**, TanStack Query |
| Temps réel | SSE (préparé en V1, utilisé en V2) |
| Auth | Session cookie (`HttpOnly`, `Secure`, `SameSite=Strict`), mot de passe argon2id ; tokens API hashés (SHA-256) avec scopes |
| Reverse proxy | Caddy, `tls internal` |
| Déploiement | Docker Compose : `caddy`, `api`, `web`, `postgres` |
| CI | GitHub Actions : lint, tests (Postgres via testcontainers), build, Trivy, push GHCR |

## 2. Arborescence

```
.
├── openapi/openapi.yaml
├── api/                      # backend Go
│   ├── cmd/api/main.go
│   ├── internal/{http,auth,store,service,outbox}/
│   ├── db/migrations/        # goose
│   ├── db/queries/           # sqlc
│   ├── sqlc.yaml
│   └── Dockerfile            # multi-stage → distroless/static, user non-root
├── web/                      # Next.js TS
│   └── Dockerfile
├── cli/wt/                   # CLI Go pour l'agent
├── agent/                    # à copier sur le VPS
│   ├── CLAUDE.md
│   ├── run.sh
│   └── systemd/{stage-hunt.service,stage-hunt.timer}
├── deploy/
│   ├── compose.yml
│   ├── compose.dev.yml
│   ├── Caddyfile
│   └── .env.example
├── scripts/import_v1.go      # import SQLite v1 → Postgres
├── .github/workflows/ci.yml
├── Makefile                  # gen, lint, test, build, up, down
└── HANDOFF.md
```

## 3. Modèle de données (V1)

Toutes les tables : `id bigint generated always as identity`, `created_at`/`updated_at timestamptz not null default now()`.

- **users** : `email citext unique`, `password_hash text`. Un seul utilisateur, créé par `api create-user`.
- **sessions** : `user_id`, `token_hash bytea unique`, `expires_at`.
- **api_tokens** : `name`, `token_hash bytea unique`, `scopes text[]`, `last_used_at`, `revoked_at`.
- **companies** : `name citext unique`, `sector`, `city`, `website`, `size`, `notes`.
- **contacts** : `company_id → companies on delete set null`, `name`, `role`, `email`, `phone`, `linkedin`, `source`, `notes`.
- **applications** : `company_id → companies on delete cascade`, `offer_id → offers on delete set null`, `title`, `kind` enum `stage|alternance|cdi|cdd|autre`, `url`, `status` enum `a_postuler|envoyee|relancee|entretien|offre|refus|sans_reponse`, `applied_on date`, `next_action`, `next_action_on date`, `cv_version`, `cover_letter text`, `notes`.
- **interactions** : `application_id → applications on delete cascade`, `contact_id → contacts on delete set null`, `happened_on date`, `kind` enum `mail|appel|entretien|salon|autre`, `summary`.
- **offers** :
  - `url text unique not null` (normalisée : sans paramètres de tracking, sans fragment)
  - `fingerprint text unique not null` = hash(`lower(company)` + `lower(title)` + `city`) pour attraper la même offre sur deux sites
  - `title`, `company_name`, `city`, `remote` enum `non|partiel|total`, `kind` enum `stage|alternance`
  - `source` (ex. `labonnealternance`, `france_travail`, `wttj`, `manuel`), `published_on date`, `start_on date`, `duration_months int`
  - `description text`, `tech text[]`
  - `score int check (0..100)`, `score_reason text`
  - `status` enum `nouvelle|retenue|ecartee|expiree`, `discard_reason text`
  - `found_at timestamptz`
  - index GIN trigramme sur `title` et `company_name`, index `(status, score desc)`
- **profile** : une seule ligne, `data jsonb` validé côté API (schéma en §4).
- **agent_runs** : `kind` enum `matin|midi|soir|manuel`, `started_at`, `finished_at`, `status` enum `ok|partiel|erreur`, `sources jsonb` (source → nb vues/ajoutées), `offers_added int`, `summary text`, `error text`.

Prévu V2 (ne pas coder en V1, mais ne rien faire qui l'empêche) : `messages` (`author alain|claude`, `body`, `offer_id`, `handled_at`), table `outbox` pour Discord.

## 4. Profil (contenu initial, modifiable dans l'UI)

```json
{
  "recherche": [
    {"type": "stage", "debut": "2027-04", "fin": "2027-07"},
    {"type": "alternance", "debut": "2027-09", "commentaire": "3e année, rythme école/entreprise"}
  ],
  "domaines": ["infrastructure réseau", "DevOps", "infrastructure cloud", "administration systèmes"],
  "technos_plus": ["Linux", "Proxmox", "Terraform", "Ansible", "Docker", "Kubernetes", "OpenShift", "AWS", "pfSense", "CI/CD"],
  "lieux": {"prioritaires": ["Bordeaux", "Mérignac", "Talence", "Bègles"], "remote_accepte": true, "ailleurs": "à signaler seulement si score ≥ 85"},
  "exclusions": ["postes 100 % développement applicatif", "support N1 pur", "commercial"],
  "entreprises_cibles": [],
  "entreprises_exclues": [],
  "score_min_notification": 80
}
```

## 5. API (V1)

Préfixe `/api/v1`. Erreurs au format RFC 9457 (`application/problem+json`). Pagination par curseur (`?cursor=&limit=`).

- Auth : `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- Tokens : `GET/POST /tokens`, `DELETE /tokens/{id}` (le secret n'est affiché qu'à la création)
- CRUD : `/companies`, `/contacts`, `/applications` (+ `PATCH /applications/{id}/status`), `/interactions`
- Offres :
  - `GET /offers?status=&kind=&min_score=&q=`
  - `POST /offers` → **upsert** sur `url` puis `fingerprint` ; renvoie `{created: bool, offer}`
  - `GET /offers/{id}`, `PATCH /offers/{id}` (score, notes…)
  - `POST /offers/{id}/retain` → crée la company si besoin + une application `a_postuler` liée, passe l'offre en `retenue`
  - `POST /offers/{id}/discard` `{reason}`
  - `GET /offers/exists?url=` (pour que l'agent évite le travail inutile)
- Profil : `GET /profile`, `PUT /profile`
- Runs : `POST /agent-runs` (début), `PATCH /agent-runs/{id}` (fin), `GET /agent-runs`
- Dashboard : `GET /dashboard` (compteurs par statut, offres nouvelles ≥ score_min, relances dues aujourd'hui)
- Santé : `GET /healthz`, `GET /readyz`, `GET /metrics` (Prometheus, non exposé par Caddy)

Scopes des tokens : `offers:write`, `offers:read`, `profile:read`, `runs:write`, `applications:read`. Le token de l'agent n'a **que** ceux-là. Les sessions utilisateur ont tout.

Sécurité : rate limit sur `/auth/login`, CSRF via `SameSite=Strict` + vérification `Origin`, en-têtes de sécurité (CSP, `X-Frame-Options`, etc.) posés par Next et Caddy, logs JSON (`slog`) sans secrets.

## 6. Front (V1)

- **Connexion**
- **Aujourd'hui** : offres nouvelles au-dessus du seuil, relances dues, candidatures `a_postuler`, dernier run de l'agent
- **Offres** : liste filtrable (statut, type, score, recherche), carte = titre, entreprise, ville, score + raison, technos, source, date. Actions *Retenir* / *Écarter* (raison obligatoire, choix rapides + texte libre)
- **Candidatures** : kanban (reprise de la v1) + fiche avec lettre de motivation éditable
- **Entreprises**, **Contacts** : reprise de la v1
- **Profil** : formulaire structuré sur le JSON du §4
- **Activité** : liste des `agent_runs`
- **Réglages** : gestion des tokens API

UI sobre, responsive (utilisable sur téléphone), thème sombre.

## 7. CLI `wt` (pour l'agent)

Binaire Go statique, config par env : `WT_URL`, `WT_TOKEN`. Sortie JSON uniquement.

```
wt profile get
wt offers exists --url <url>
wt offers add --json <fichier|->      # upsert, renvoie {created, offer}
wt offers list --status nouvelle --min-score 0
wt runs start --kind matin             # renvoie {id}
wt runs finish --id <id> --status ok --summary <txt> --sources <json> --added <n>
```

## 8. Agent sur le VPS (`agent/`)

- Installé dans `/home/claude-runner/agents/stage-hunt/` (copie de `agent/`).
- `CLAUDE.md` de l'agent : rôle (veille stage/alternance), lire le profil via `wt profile get`, sources par ordre de priorité (API La bonne alternance, API France Travail, Welcome to the Jungle, HelloWork, APEC, pages carrières des entreprises cibles), **jamais LinkedIn ni Indeed en automatique**, ne jamais postuler, vérifier `wt offers exists` avant d'analyser une offre, score sur 100 avec raison d'une phrase, tenir compte des `discard_reason` récents pour ajuster.
- Rôle des passages : matin = collecte complète ; midi = uniquement les nouveautés depuis le matin ; soir = vérifie les offres expirées + résumé de la journée.
- Permissions (`.claude/settings.json`) : `WebSearch`, `WebFetch`, `Read`, `Bash(wt *)`. Rien d'autre. `disableAllHooks: true`.
- `run.sh` : `wt runs start` → `claude -p "<consigne du passage>"` → `wt runs finish`. En cas d'échec, finir le run en `erreur` avec le message.
- `systemd/stage-hunt.timer` : `OnCalendar=*-*-* 07:30,12:30,18:30`, `RandomizedDelaySec=10m`, `Persistent=true`. Service `Type=oneshot`, `User=claude-runner`, `TimeoutStartSec=45min`, `EnvironmentFile` pour `WT_URL`/`WT_TOKEN`.

## 9. Déploiement

- `deploy/compose.yml` : Postgres avec volume nommé et healthcheck ; `api` et `web` en non-root, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges`, limites mémoire/CPU ; seul Caddy publie des ports (443, et 80 → redirection), sur `BIND_ADDR`.
- `Caddyfile` : `tls internal`, `/api/*` → `api:8080`, le reste → `web:3000`. `/metrics` non routé.
- `.env.example` : `BIND_ADDR`, `DOMAIN`, `POSTGRES_PASSWORD`, `SESSION_SECRET`.
- `make up` / `make down` / `make logs`.
- Sauvegarde : script `deploy/backup.sh` (`pg_dump -Fc` daté, rotation 14 jours) + unité systemd timer d'exemple.
- `scripts/import_v1.go` : lit le fichier SQLite v1 et importe companies, contacts, applications, interactions en conservant les liens. Idempotent.

## 10. CI (`.github/workflows/ci.yml`)

Sur PR et push `v2`/`main` : vérifier que le code généré est à jour (`make gen` puis `git diff --exit-code`), `golangci-lint`, `go test ./...` (testcontainers Postgres), `eslint` + `tsc --noEmit` + tests front, build des images, scan Trivy (échec sur CRITICAL), push GHCR uniquement sur `main`.

## 11. Ordre de réalisation (V1)

1. Squelette monorepo, Makefile, `deploy/compose.dev.yml` (Postgres local), CI minimale.
2. `openapi.yaml` complet V1 + génération (Go, TS).
3. Migrations + requêtes sqlc + store testé.
4. Auth (users, sessions, tokens, scopes) testée.
5. Endpoints CRUD v1 + offres + profil + runs + dashboard, testés.
6. CLI `wt` + tests.
7. Front : connexion, Offres, Profil, Activité, puis reprise Candidatures/Entreprises/Contacts, puis Aujourd'hui, Réglages.
8. Compose prod + Caddy + backup + import v1.
9. Dossier `agent/`.
10. README (installation, bascule v1 → v2, exploitation) + PR.

## 12. Définition de « fini » pour la V1

- `make test` et `make lint` verts, CI verte sur la PR.
- `make up` sur une machine vierge donne l'app en HTTPS, connexion OK.
- `wt offers add` deux fois avec la même offre ne crée qu'une ligne.
- Un token sans scope `offers:write` reçoit 403 sur `POST /offers`.
- L'import v1 reproduit les données de test v1 à l'identique.
- `run.sh` exécuté à la main crée un `agent_run` visible dans la page Activité.

## Hors périmètre V1 (V2/V3)

Chat avec Claude (table `messages` + SSE + poller minute), lettre et variante de CV générées par l'agent, notifications Discord (outbox), apprentissage par les rejets avancé, page Stats.
