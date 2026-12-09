# HANDOFF — Work-tracking v2

Fichier de reprise : un autre Claude doit pouvoir continuer avec ce fichier et `SPEC.md` (la référence, à ne pas modifier).

## État

- Branche `v2`, créée le 2026-12-09 depuis `main` (`992779d`).
- Étape en cours (SPEC §11) : **1. Squelette monorepo, Makefile, `deploy/compose.dev.yml`, CI minimale.**
- Fini : rien encore côté code v2. `SPEC.md` et ce fichier commités.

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

Incohérences relevées dans SPEC.md :
- §0 « commits poussés régulièrement » : remplacé par « pas de push » (règle d'Alain).

## Bloquants pour Alain

- Aucun. Optionnel : `sudo dnf install postgresql` pour avoir `psql` sur l'hôte (sinon `docker compose exec postgres psql`).
- Pousser quand tu veux : `git push -u origin v2` (et `main`, qui a 4 commits locaux de restes v1).

## Comment lancer

À compléter à la fin de l'étape 1.
