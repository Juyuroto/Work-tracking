# HANDOFF — Work-tracking v2

Fichier de reprise : un autre Claude doit pouvoir continuer avec ce fichier et `SPEC.md` (la référence, à ne pas modifier).

## État

- Branche `v2`, créée le 2026-12-09 depuis `main` (`992779d`).
- Étape en cours (SPEC §11) : **2. `openapi.yaml` complet V1 + génération (Go, TS).**
- Fini :
  - Étape 1 : module Go racine + `api/cmd/api` (chi, `GET /api/v1/healthz`, slog JSON, arrêt propre) ; `web/` Next.js 16 TS strict (page vide) ; `Makefile` (`lint`, `test`, `build`, `dev-db`, `dev-db-down`) ; `deploy/compose.dev.yml` (Postgres 19) ; `deploy/.env.example` ; CI minimale (`.github/workflows/ci.yml`). `make lint` et `make test` verts. CI jamais exécutée (rien n'est poussé).

## Reste à faire

1. Squelette monorepo, Makefile, `deploy/compose.dev.yml` (Postgres local), CI minimale.
2. `openapi/openapi.yaml` complet V1 + génération (Go, TS).
3. Migrations + requêtes sqlc + store testé.
4. Auth (users, sessions, tokens, scopes) testée.
5. Endpoints CRUD + offres + profil + runs + dashboard, testés.
6. CLI `wt` + tests.
7. Front : connexion, Offres, Profil, Activité, puis Candidatures/Entreprises/Contacts, puis Aujourd'hui, Réglages.
8. Compose prod + Caddy + backup + import v1.
9. Dossier `agent/`.
10. README + suppression de la v1 (`backend/`, `frontend/`, `compose*.yml`, après accord d'Alain fichier par fichier) + PR (ouverte par Alain).

## Décisions

Règles de travail (priment sur SPEC §0 et la consigne v2, choix d'Alain du 2026-12-09) :
- **Jamais de `git push` ni de `gh pr create`** : commits locaux seulement, Alain pousse et ouvre la PR `v2 → main`.
- Messages de commit : `[TAG] message in English, imperative mood` (ex. `[FEAT] Add offers upsert`), sans ligne d'attribution. Petits commits, `git add` par chemin (jamais `-A` : le sandbox crée de faux `.bashrc`, `.mcp.json`… à la racine).
- Le travail v1 non commité qui restait sur `main` a été commité sur `main` avant la création de `v2` (4 commits, non poussés).
- Ne jamais toucher à la VM 107 ni à la base de prod v1. Le test d'import v1 utilise une base SQLite créée avec le schéma de `backend/db.py` (sur `main`).
- Suppressions : uniquement avec l'accord d'Alain, une par une.
- Code Go → agent `back`, code front → agent `front`, Docker/CI/Makefile → agent `infra` (un hook bloque les écritures directes de Claude sur `.go`/`.tsx`).

Choix techniques :
- **Go 1.27.5** (dernière stable au 2026-12-09). Fedora 43 livre Go 1.26 avec `GOTOOLCHAIN=local` : le Makefile exporte `GOTOOLCHAIN=auto`, Go télécharge alors 1.27.5 tout seul (pas de sudo).
- **PostgreSQL 19** (`postgres:19-alpine`, dernière majeure au 2026-12-09).
- **Docker** (moby 29.9 de Fedora, Compose v5) et pas Podman : testcontainers passe par `/var/run/docker.sock`. Dans le sandbox de Claude Code, Docker et les tests testcontainers doivent tourner hors sandbox (le socket y est refusé).
- Outils Go installés par `go install` (compilés avec Go 1.27.5) : sqlc v1.31.1, goose v3.30.2, oapi-codegen v2.9.0, golangci-lint v2.16.0.
- `.gitignore` : `compose.dev.yml` et `CLAUDE.md` ancrés à la racine (`/…`), sinon `deploy/compose.dev.yml` et `agent/CLAUDE.md` seraient ignorés.
- **Un seul module Go** à la racine (`github.com/Juyuroto/Work-tracking`) pour `api/`, `cli/`, `scripts/` : un seul `go.mod`, le CLI réutilise le client généré sans `go.work`.
- Le Makefile liste les paquets Go (`GO_PKGS := ./api/...`) au lieu de `./...` : `node_modules` contient un paquet Go (`flatted`) que Go compilerait. **Ajouter `./cli/...` et `./scripts/...` à `GO_PKGS` quand ils existent.**
- golangci-lint : défauts + gosec, errorlint, bodyclose, revive, noctx ; formatters gofmt + goimports (`.golangci.yml`, format v2). En CI : `install-mode: goinstall` (compilé avec le Go de `go.mod`). Dans le sandbox Claude : `GOLANGCI_LINT_CACHE=$TMPDIR/glc` (`~/.cache` en lecture seule).
- CI : actions épinglées par SHA (checkout v7, setup-go v7, setup-node v7, golangci-lint-action v9, SHA vérifiés le 2026-12-09), `permissions: contents: read`, Node 22 (= local).
- Dev : Postgres seul en conteneur (`make dev-db`, projet compose `worktracking-dev`, `127.0.0.1:5432`, volume monté sur `/var/lib/postgresql`, disposition des images ≥ 18) ; API (`go run`) et front (`npm run dev`) sur l'hôte. `deploy/.env` est lu automatiquement (dossier du fichier compose).
- Front : Next 16.5.1, React 19.3.1, TypeScript 5.9.3 (`eslint-config-next` 16.5.1 exige TS < 6.1), ESLint 10 ; `strict` + `noUncheckedIndexedAccess` ; alias `@/*` → `src/*` ; tests `node --test` + type stripping de Node ≥ 22.18 (sans dépendance ; Vitest/Testing Library seulement si des composants doivent être testés) ; thème sombre seul ; profil « perso » des normes front (site privé) ; `poweredByHeader: false`. À faire plus tard : en-têtes de sécurité/CSP (étape 7), `output: 'standalone'` (étape 8).
- Agents : l'agent `infra` ne peut pas écrire de fichiers (hook `garde-infra.sh`) : il propose, Claude écrit.
- À l'étape 2 : `API_ADDR` par défaut `127.0.0.1:8080` au lieu de `:8080` (relecture), le conteneur passera `API_ADDR=:8080`.

Incohérences relevées dans SPEC.md :
- §0 « commits poussés régulièrement » : remplacé par « pas de push » (règle d'Alain).
- §5 range « Santé : `/healthz`, `/readyz`, `/metrics` » sous le préfixe `/api/v1`, mais §9 dit que Caddy route `/api/*` et ne route pas `/metrics`. Interprétation retenue (à appliquer à l'étape 2) : ces trois routes à la racine de l'API, hors `/api/v1`, donc jamais exposées par Caddy. Pour l'instant healthz est sous `/api/v1/healthz`.
- §9 demande `SESSION_SECRET` dans `.env.example`, alors que les sessions de §1/§3 sont des jetons aléatoires stockés hachés (aucun secret de signature requis). Gardé dans `.env.example` ; à l'étape 4, l'utiliser seulement s'il sert (sinon le retirer et le noter ici).

## Bloquants pour Alain

- **Créer et commiter `deploy/.env.example`** (le sandbox de Claude refuse tout fichier `.env.*`, même un exemple). Contenu :
  ```
  # Interface d'écoute de Caddy (prod) ; 127.0.0.1 pour un test local.
  BIND_ADDR=127.0.0.1
  # Nom de domaine servi par Caddy (tls internal).
  DOMAIN=worktracking.example.test
  # Mot de passe Postgres : openssl rand -hex 32
  POSTGRES_PASSWORD=change-me
  # Clé de signature des sessions : openssl rand -hex 32
  SESSION_SECRET=change-me
  ```
  Puis `git add deploy/.env.example && git commit -m "[CONFIG] Add deploy env example"`.
- Optionnel : `sudo dnf install postgresql` pour avoir `psql` sur l'hôte (sinon `docker compose -f deploy/compose.dev.yml exec postgres psql -U worktracking`).
- Pousser quand tu veux : `git push -u origin v2` (et `main`, qui a 4 commits locaux de restes v1). La CI n'a jamais tourné : à surveiller au premier push.
- Question non bloquante : la norme projet front `docs/standards/frontend.md` décrit la v1 (JavaScript). La mettre à jour pour la v2 (TypeScript strict, TanStack Query, openapi-fetch) avant l'étape 7 ?

## Comment lancer

Prérequis : Go (n'importe quelle version récente : `GOTOOLCHAIN=auto` télécharge 1.27.5), Node ≥ 22.18, Docker + Compose, `golangci-lint` v2.16.0 (`GOTOOLCHAIN=go1.27.5 go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0`).

```sh
cp deploy/.env.example deploy/.env      # puis remplacer les valeurs factices
make dev-db                             # Postgres 19 sur 127.0.0.1:5432 (make dev-db-down pour arrêter)
GOTOOLCHAIN=auto go run ./api/cmd/api   # API sur :8080 (API_ADDR pour changer)
npm --prefix web run dev                # front sur http://localhost:3000
make lint                               # golangci-lint + eslint + tsc
make test                               # go test + node --test
make build                              # bin/api + build Next
```

Dans le sandbox de Claude Code : les commandes `docker` (et plus tard les tests testcontainers) doivent tourner hors sandbox ; lancer le lint avec `GOLANGCI_LINT_CACHE=$TMPDIR/glc`.
