# HANDOFF — Work-tracking v2

Fichier de reprise : un autre Claude doit pouvoir continuer avec ce fichier et `SPEC.md` (la référence, à ne pas modifier).

## Dernière tâche (2026-12-10) : corrections de la revue, plateformes et recherche à la demande — faite

- Corrections de la 2e liste Discord (`063ab03`..`404e96d`, `f12aa43`, `8c84bab`) :
  - formulaire d'édition d'une candidature en pleine largeur ; « En retard » ou « À faire » selon la même règle partout (`actionDueState`) ;
  - date d'envoi posée par l'API à la création ou à la mise à jour en `envoyee` sans date ; URL http(s) et e-mail validés côté API (`fields.go`) et côté front (`safeHttpUrl`) ;
  - fiche contact : actions dans l'en-tête ; cartes Entreprises, Contacts et jetons en 20rem ; boutons toujours dans l'ordre Annuler puis Enregistrer ;
  - profil : valeurs pleine largeur, résumé des sections repliées, barre « Enregistrer » collante ;
  - jetons : lecture seule cochée par défaut, badge « Fourni par le .env » et avertissement spécifique à la révocation du jeton `agent` ;
  - offres : filtres dans l'URL (`filtersParams.ts`), formulaire d'écart en surimpression (Échap le ferme) ;
  - connexion : retour à la page demandée via `?suite=` (`lib/next-path.ts`, chemins relatifs seulement) ;
  - échanges : bascule « Fermer le formulaire », notice effacée au bout de 5 s ;
  - Aujourd'hui : badges homogènes ; Activité : noms de sources entiers.
- Plateformes (`218e21e`, `89a39cc`, `ec20b51`) : table `sources` (6 sources initiales), CRUD `/api/v1/sources`, `wt sources list --enabled`, page `/plateformes` (ajout, ordre, activer, modifier, supprimer). L'agent lit ses sources au début de chaque passe ; ses `notes` sont des indications, jamais des ordres.
- Recherche à la demande (`218e21e`, `89a39cc`, `ebddddc`) :
  - table `agent_run_requests` (une seule demande en attente) ; `POST /runs/requests` et `GET /runs/requests/latest` (session), `POST /runs/requests/claim` (jeton `runs:write`) ; `wt runs claim-request` ;
  - `agent/poll.sh`, lancé toutes les 2 min par `stage-hunt-poll.timer`, prend le verrou `flock` partagé avec `run.sh`, réclame la demande puis lance `run.sh manuel` ;
  - bouton « Lancer une recherche » sur Activité et dans la carte du dernier passage, états `pending`, `running` et `stale` (plus de 10 min sans prise en charge : vérifier le timer).
- Vérifié : lint, typecheck, 118 tests front, `next build`, `go build`, `go vet`, golangci-lint, tous les tests Go (intégration Postgres comprise), deux relectures, et un parcours complet dans Chromium sur la stack de démo (agent simulé avec `wt`).
- Limites connues :
  - une demande réclamée dont la passe échoue avant `wt runs start` est perdue : il faut recliquer (Discord prévient si `run.sh` échoue à ouvrir le run) ;
  - `stage-hunt-poll.service` charge tout `deploy/.env` comme `stage-hunt.service`, avec la même liste de variables retirées ;
  - `systemd-analyze verify` n'a pas pu tourner sur les nouvelles unités ;
  - le mobile n'a pas été testé dans un navigateur.

## Tâche précédente (2026-12-10) : revue visuelle et test complet dans Chromium — faite

- Revue des pages, puis test de chaque fonction, avec des captures annotées envoyées sur le Discord d'Alain.
- Corrigé (`575a459`..`55c5aef`) :
  - `lib/sources.ts` (`sourceLabel`) ;
  - icône `Award` pour le niveau ;
  - `OfferFacts`, les badges niveau, début et durée ;
  - cartes d'offres : grille de 340 px, actions en bas, « +N » technos ;
  - détail : récap en premier avec ses libellés en gras (`recap.ts`), raison du score dans l'en-tête ;
  - Aujourd'hui : le titre mène au détail ;
  - kanban : colonnes de 260 px, la carte ne déborde plus ;
  - Activité : noms de sources tronqués.
- Vérifié : lint, typecheck, 90 tests, relecture et contrôle à l'écran. `next build` n'a pas été relancé.
- Reste, signalé sur Discord et non corrigé :
  - le formulaire d'édition d'une candidature est trop étroit ;
  - une candidature créée en « Envoyée » n'a pas de date d'envoi ;
  - les URL sans `https://` sont enregistrées puis masquées ;
  - un e-mail de contact invalide est accepté ;
  - les champs du profil sont trop étroits ;
  - l'avertissement manque à la révocation du jeton `agent`, et les droits sont tous cochés par défaut ;
  - les cartes d'Entreprises et de Contacts sont trop étroites ;
  - une relance passée s'affiche « À faire » au lieu d'« En retard » ;
  - les filtres d'offres ne sont pas dans l'URL ;
  - après la connexion, on n'est pas renvoyé vers la page demandée.
- Non testé : le mobile et les suppressions.

## Tâche antérieure (2026-12-10) : détail d'une offre, niveau et dates — faite

- API et agent : `level` (`d4a6cb2`), consignes de l'agent pour le niveau, les dates et le récap (`a4509e5`).
- Front (`cc12175`, `70a3990`, `ab86b3e`) :
  - `features/offres/dates.ts` : `formatStart` (« Début avril 2027 », sans `Date`, donc sans décalage de fuseau) et `formatMonths` (« 6 mois »), avec leurs tests ;
  - page `/offres/[id]` (`OfferDetail.tsx`), avec `useOffer` (clé `['offers','detail',id]`) et les actions Retenir et Écarter. Après l'action, le focus revient sur le `h1`. En cas d'erreur, `['offers']` est invalidé ;
  - carte d'offre : niveau, début et durée affichés ; le titre est un lien étiré vers le détail ; un petit lien externe ouvre l'annonce. Les actions et le formulaire d'écart sont dans `card__action`, au-dessus du `::after`.
- Vérifié : lint, typecheck, 84 tests, `next build`, relecture. **Non vérifié dans un navigateur** : le clic dans le formulaire d'écart et le focus.
- Hors périmètre : sur une offre déjà `retenue` à l'ouverture, il n'y a pas de lien vers la candidature, car l'API ne renvoie pas son id.
- Reste à Alain : fusionner `v2` dans `main` et pousser, puis faire la mise à jour du VPS décrite dans le README (« Mise à jour »).

## État

- Branche `v2`, créée le 2026-12-09 depuis `main` (`992779d`).
- Étapes 1 à 10 de la SPEC finies. `v2` a été fusionnée dans `main` (`f7d7d05`) et l'app est déployée sur le VPS. Travail en cours : voir « Tâche en cours » plus haut.
- Fini :
  - Étape 10 (`00e91e8`..) :
    - suppression, avec l'accord d'Alain, de `backend/`, `frontend/` et `compose.yml` (versionnés) et de `compose.dev.yml` (local) ;
    - schéma SQLite v1 figé dans `scripts/testdata/v1_schema.sql` pour les tests de l'import (`292fe97`) ;
    - README v2 : développement, déploiement VPS (app, certificat, agent, sauvegarde, sécurité) et mise à jour.
  - Étape 9 : dossier `agent/`, plus `wt offers add --data` (`1f3cc2e`). `cli/wt/agent_run_test.go` teste `run.sh` de bout en bout avec un faux `claude` : succès, échec et absence de webhook.
  - Fin de l'étape 8 : CI avec build des images, Trivy et push GHCR (`3396c42`).
  - Étape 8 (`cb7dce0`..`89cd1ce`) : images `api` (distroless nonroot, binaires `/api` et `/import-v1`) et `web` (Next standalone, `node`), `deploy/compose.yml` durci, `deploy/Caddyfile`, rôle Postgres applicatif, `deploy/backup.sh` + unités systemd, `scripts/import_v1.go` testé (testcontainers), `make up/down/logs`. Stack de prod testée en local de bout en bout (projet `worktracking-test`, puis supprimé) : migrations, connexion via Caddy, cookie `__Host-`, CSP à nonce, HSTS unique, en-têtes `/api`, `/metrics` en 404, HTTP→HTTPS, web sans accès à Postgres.
  - Avant l'étape 8 : passe « scroll minimal » (`03ea7c9`..`66b1372`) et retrait des boutons mail/appel des cartes contact (`89596df`, demande d'Alain : les coordonnées restent dans la fiche contact).
  - Étape 7, passe A : socle du front (TanStack Query, client `openapi-fetch`, proxy d'auth, CSP à nonce, en-têtes, rewrite `/api` en dev, thème sombre) + pages Connexion, Offres, Profil, Activité.
  - Étape 7, passe B : Candidatures (kanban + création + fiche), Entreprises, Contacts, Échanges (sur les fiches candidature et contact).
  - Étape 7, passe C : Aujourd'hui (`/`, arrivée après connexion) et Réglages (`/reglages`, jetons API). Front fonctionnellement complet.
  - Refonte visuelle (demande d'Alain : très visuel, infos regroupées, pleine largeur) : charte `docs/standards/design-v2.md`, guide du socle `docs/standards/socle-front-v2.md`, socle commun (`7d3c841`) puis un commit par page (jusqu'à `78826fc`). Rien n'a été vu dans un navigateur.
  - Étape 6 : CLI `wt` (`cli/wt/`), binaire statique, testé de bout en bout contre la vraie API (13 tests). `make build` produit `bin/api` et `bin/wt` (`CGO_ENABLED=0`).
  - Étape 5 : toutes les opérations du contrat implémentées (`api/internal/http/server/`, un fichier par domaine), validation des requêtes contre le contrat, `/readyz` et `/metrics`, ~137 tests et sous-tests HTTP de bout en bout.
  - Étape 4 : auth complète (`api/internal/auth/`, `api/internal/http/server/`, `api/internal/http/problem/`), serveur généré branché sous `/api/v1`, `api create-user`. Login, logout, me et tokens implémentés ; les autres opérations répondent 501 en attendant l'étape 5.
  - Étape 3 : migrations goose embarquées (`api/db/migrations/`, appliquées au démarrage de l'API), requêtes sqlc (`api/db/queries/`), store dans `api/internal/store/` (code sqlc + `store.go`, `offers.go`), testé sur Postgres 19 via testcontainers. `main.go` lit `DATABASE_URL`, ouvre un pool pgx, migre, puis sert.
  - Étape 2 : `openapi/openapi.yaml` (OpenAPI 3.0.3, tout SPEC §5) ; serveur Go généré (chi + strict-server) dans `api/internal/http/oapi/`, client Go du CLI dans `cli/wt/internal/client/`, types TS + client `openapi-fetch` dans `web/src/lib/api/` ; `make gen` (déterministe) et job CI `gen`. Aucun handler implémenté (étape 5), serveur généré pas encore branché dans `main.go`.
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

- **Un seul `.env` (2026-12-10, demande d'Alain : « faire passer un max par le .env pour limiter les commandes »)**. `deploy/.env` contient `POSTGRES_PASSWORD`, `POSTGRES_APP_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `WT_TOKEN` et `DISCORD_WEBHOOK_URL`.
  - Au démarrage, l'API crée le compte à partir de `ADMIN_EMAIL` et `ADMIN_PASSWORD`, ou remet son mot de passe à jour. Elle crée aussi le jeton `agent` (4 scopes) à partir de `AGENT_TOKEN`, que le compose alimente avec `WT_TOKEN`.
  - Remplace la note plus ancienne « ni e-mail ni mot de passe en variable d'environnement ». `create-user` reste disponible.
  - L'unité `stage-hunt.service` lit `/opt/worktracking/deploy/.env` et fixe `WT_URL=http://127.0.0.1:8080`.
  - Son `ExecStart` passe par `/usr/bin/env -u` pour retirer les mots de passe Postgres, `ADMIN_EMAIL` et `ADMIN_PASSWORD` avant `run.sh`. Sans ça, ils resteraient lisibles dans `/proc/<pid>/environ` du parent, sous le même utilisateur que Claude (relecture).
  - `run.sh` retire en plus le webhook à Claude et garde `WT_TOKEN`, dont `wt` a besoin.
  - Un changement de mot de passe par le `.env` ferme les sessions ouvertes.
  - Un jeton `agent` révoqué dans l'app reste révoqué : pour en changer, on met un nouveau `WT_TOKEN`. Le démarrage supprime les autres jetons nommés `agent`.
  - Un compte existant avec un autre e-mail que `ADMIN_EMAIL` empêche l'API de démarrer.
  - Les valeurs du `.env` ne doivent contenir ni espace, ni guillemet, ni `$`, ni `#` : Compose et systemd ne les lisent pas de la même façon.

- **Réorganisation (2026-12-10, demande d'Alain)** : tout le Go est dans `backend/` (`api/`, `cli/`, `scripts/`, `openapi/`, `go.mod`, `.golangci.yml`, `.dockerignore`), et le front Next.js est dans `frontend/` (ex-`web/`). Le chemin du module Go ne change pas. Les commandes Go se lancent depuis `backend/` (`go -C backend …`, voir le `Makefile`). Dans les notes plus anciennes, lire `api/…` comme `backend/api/…` et `web/…` comme `frontend/…`. Le garde-fou d'Alain bloque les modifications de la session principale dans `frontend/` et `backend/` : passer par les agents front et back.

- **Simplification (2026-12-10, demande d'Alain : « quelque chose de simple en localhost »)**. Ces points remplacent les notes plus anciennes sur Caddy, le HTTPS et le durcissement :
  - **Plus de Caddy ni de HTTPS** : `deploy/Caddyfile` est supprimé. Le web publie `127.0.0.1:3000` et l'API `127.0.0.1:8080`, sur le VPS uniquement.
  - Alain ouvre l'app depuis son PC avec `ssh -L 3000:localhost:3000`, puis `http://localhost:3000`. Le cookie `__Host-wt_session` (`Secure`) est accepté sur `http://localhost` par Chrome et Firefox, pas par Safari.
  - Le front transmet lui-même `/api/*` à l'API : l'image web est construite avec `API_BASE_URL=http://api:8080` (build arg dans `deploy/compose.yml` et `ARG` dans `web/Dockerfile`), et le rewrite de `next.config.mjs` est figé dans le build.
  - Les en-têtes que posait Caddy sur `/api` (nosniff, no-store, CSP) ont disparu. C'est accepté, car l'app n'est joignable qu'en local.
  - L'agent utilise `WT_URL=http://127.0.0.1:8080` : `wt` accepte `http://` en boucle locale. Plus aucun certificat à installer.
  - `make up` ajoute `--remove-orphans`, ce qui supprime l'ancien conteneur Caddy lors de la migration.
  - **Plus de CI** : `.github/` a été supprimé à la demande d'Alain. Les contrôles se font en local avec `make lint` et `make test`.
  - **Sécurité avancée retirée** : plus d'unité systemd durcie, plus de fichier de secrets dans `/etc`, plus de règle nft. On garde :
    - un jeton de l'agent avec 4 scopes ;
    - des permissions fines pour Claude, avec `expire` seulement le soir ;
    - l'`env -u` de `run.sh`, qui cache le webhook et les clés à Claude ;
    - le rôle Postgres non superuser ;
    - des conteneurs non root.
  - Écarts à la SPEC (§9 HTTPS par Caddy, §10 Trivy et GHCR) : décision d'Alain.

Règles de travail (priment sur SPEC §0 et la consigne v2, choix d'Alain du 2026-12-09) :
- **Jamais de `git push` ni de `gh pr create`** : commits locaux seulement, Alain pousse et ouvre la PR `v2 → main`.
- Messages de commit : `[TAG] message in English, imperative mood` (ex. `[FEAT] Add offers upsert`), sans ligne d'attribution. Petits commits, `git add` par chemin (jamais `-A` : le sandbox crée de faux `.bashrc`, `.mcp.json`… à la racine).
- Le travail v1 non commité qui restait sur `main` a été commité sur `main` avant la création de `v2` (4 commits, non poussés).
- Ne jamais toucher à la VM 107 ni à la base de prod v1. Le test d'import v1 utilise une base SQLite créée avec le schéma de `backend/db.py` (sur `main`).
- Suppressions : uniquement avec l'accord d'Alain, une par une.
- Code Go → agent `back`, code front → agent `front`, Docker et Makefile → agent `infra`, qui propose seulement (un hook l'empêche d'écrire) : la session principale applique ce qui est hors de `frontend/` et `backend/` (un hook bloque les écritures directes de Claude sur `.go`/`.tsx` et dans `frontend/` et `backend/`).
- **Code sans aucun commentaire** (demande d'Alain du 2026-12-09) : ni doc comments, ni commentaires de ligne/bloc, ni `# vX` après les SHA d'actions. Restent seulement les directives lues par les outils : `//go:generate`, `//go:embed`, `//go:build`, `//nolint`, annotations goose (`-- +goose Up`…) et sqlc (`-- name: …`), en-têtes « Code generated » des fichiers générés (non modifiés à la main). Les explications vont ici ou dans les messages de commit. golangci-lint : preset d'exclusion `comments` pour que revive ne réclame pas de doc comments. À rappeler dans chaque brief d'agent.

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
- `API_ADDR` par défaut `127.0.0.1:8080` (relecture) : **le compose de l'étape 8 doit passer `API_ADDR=:8080`**, sinon Caddy ne joint pas l'API.

Contrat OpenAPI (étape 2) :
- Schémas à plat (`type: object` + `properties` + `required`), jamais d'`allOf` : avec un `required` sans `properties`, openapi-typescript génère des types faux (champs requis devenus optionnels, `Record<string, never>`). Les réponses (`Offer`, `Application`, `Company`, `Contact`, `Interaction`) répètent les champs de leur `XCreate` + `id`, `created_at`, `updated_at`.
- OpenAPI 3.0.3 (compatibilité oapi-codegen). Chemins complets sous `/api/v1`, pas de `servers` : `WT_URL` / la base du client = l'origine seule.
- Génération : oapi-codegen v2.9.0 déclaré en `tool` dans `go.mod` (`go tool oapi-codegen` via `//go:generate`, même version partout) ; openapi-typescript 7.13.0 (dev) + openapi-fetch 0.17.0, versions exactes. Fichiers générés commités : `*.gen.go`, `web/src/lib/api/schema.ts` (exclu d'ESLint). `make gen` = `go generate $(GO_PKGS)` + `npm --prefix web run gen` ; la CI vérifie qu'il ne change rien.
- Sécurité : `cookieAuth` (cookie `wt_session`, toutes les opérations) et `bearerAuth` avec scopes. `compatibility.enable-auth-scopes-on-context: true` (marqué déprécié par oapi-codegen) met `oapi.BearerAuthScopes` dans le contexte des handlers générés. **Le middleware d'auth (étape 4) doit être passé dans `ChiServerOptions.Middlewares`, pas `r.Use`** (un middleware chi global tourne avant le routage et ne voit pas ces clés). Règle : clé absente = route publique (`POST /auth/login` seulement) ; session valide = tout ; bearer = seulement si l'opération déclare `BearerAuthScopes` et que le jeton a tous ces scopes, sinon 403.
- Scopes bearer : `offers:read` (GET /offers, /offers/{id}, /offers/exists), `offers:write` (POST /offers, PATCH /offers/{id}, POST /offers/{id}/expire), `profile:read` (GET /profile), `runs:write` (POST et PATCH /agent-runs), `applications:read` (GET /applications, /applications/{id}). Tout le reste est réservé à la session, y compris **`retain` et `discard`** (l'agent ne décide pas à la place d'Alain) et `GET /agent-runs`, `/dashboard`.
- CRUD companies, contacts, applications, interactions : `PUT /{id}` = remplacement complet (un champ absent est vidé, comme en v1), corps = schéma `XCreate`. `PATCH /applications/{id}/status` pour le kanban. Offres : `PATCH /offers/{id}` partiel, qui ne touche jamais `status` ni `discard_reason` (ils changent par `retain`, `discard`, `expire`).
- Champs requis à la création : company `name` ; contact `name` ; application `company_id`, `title`, `kind` (`status` = `a_postuler` par défaut) ; interaction `application_id`, `happened_on`, `kind` ; offre `url`, `title`, `company_name`, `kind`, `source` ; run `kind` (début), `status` (fin). Champs texte optionnels omis plutôt que nullables (`*string` en Go). Ids `int64`.
- Upsert `POST /offers` : cherche par `url` puis `fingerprint` ; si trouvée, met à jour les champs descriptifs fournis (titre, entreprise, ville, remote, dates, durée, description, tech, score, score_reason, source), jamais `status`, `discard_reason`, `url`, `found_at` → 200 `{created: false, offer}` ; sinon 201 `{created: true, offer}`.
- `POST /offers/{id}/expire` (agent, passage du soir) et `retain` : 409 si l'offre n'est pas `nouvelle`. `retain` → 201 `{offer, application}`. `discard {reason}` → 200.
- Listes : pagination `cursor` opaque + `limit` (1..200, défaut 50), réponse `{items, next_cursor}` (`next_cursor` null en fin). Filtres : companies `q` ; contacts `company_id`, `q` ; applications `status`, `company_id` ; interactions `application_id`, `contact_id` ; offers `status`, `kind`, `min_score`, `q`, `sort` (`score` par défaut, `recent` = `updated_at` décroissant, pour que l'agent lise les `discard_reason` récents) ; agent-runs `kind`, du plus récent au plus ancien.
- Codes : création 201, `DELETE` 204, `DELETE /tokens/{id}` révoque (`revoked_at`). Login 200 `{id, email}` + `Set-Cookie`, 429 avec `Retry-After` (secondes) ; logout 204. `GET /offers/exists?url=` → `{exists, offer?}`. `POST /tokens` → `{token, secret}` (secret uniquement ici). Un `PATCH /agent-runs/{id}` sur un run fini → 409.
- Erreurs : `Problem` RFC 9457 (`type`, `title`, `status`, `detail`, `instance`, + `errors[{field, message}]` pour les 422), réponses communes 400/401/403/404/409/422/429.
- Dashboard : `applications_by_status`, `offers_by_status`, `new_offers` (score ≥ `score_min_notification`), `due_followups` (`next_action_on` ≤ aujourd'hui). Pour « Aujourd'hui », le front lit aussi `GET /applications?status=a_postuler` et `GET /agent-runs?limit=1`.
- Profil typé selon §4 (`debut`/`fin` au format `YYYY-MM`, `score_min_notification` 0..100, `additionalProperties: false`).
- Pas encore de validation automatique des requêtes contre le contrat (bornes, enums, longueurs) : à l'étape 5, soit valider dans les handlers, soit `embedded-spec` + middleware de validation (kin-openapi est déjà dans `go.mod`). Choisir la plus simple.
- Front : `web/src/lib/api/client.ts` exporte `api = createClient<paths>({ baseUrl })`, base vide dans le navigateur, `process.env.API_BASE_URL` côté serveur (non `NEXT_PUBLIC_`). À l'étape 7 : erreur explicite si `API_BASE_URL` manque côté serveur ; à l'étape 8 : l'ajouter au compose et à `.env.example`.

Base et store (étape 3) :
- Dépendances : pgx/v5 v5.13.0, goose/v3 v3.30.2 (bibliothèque), testcontainers-go v0.45.0 + module postgres ; sqlc v1.31.1 en `tool` dans `go.mod` (compile avec cgo : `gcc` requis, présent en local et sur `ubuntu-latest`).
- Schéma : enums Postgres (`create type … as enum`) aux valeurs exactes de §3 ; trigger commun `set_updated_at` ; fonction `like_escape` pour les recherches `ilike` (`%` et `_` échappés, compatible avec l'index trigramme) ; `profile` à une seule ligne via `singleton boolean unique check (singleton)`, initialisée par la migration `00002` avec le JSON de §4 ; `offers.found_at not null default now()`.
- Code sqlc généré directement dans le paquet `store` ; `store.Store` embarque `*Queries` (constructeur `NewStore`, car sqlc génère déjà `New`). Pas d'interface.
- Erreurs : `store.ErrNotFound` (= `pgx.ErrNoRows`), `ErrConflict`, `ErrInvalidURL` ; aides `IsUniqueViolation`, `IsForeignKeyViolation` (pour les 409/422 de l'étape 5).
- `NormalizeURL` : schéma et hôte en minuscules, ports 80/443, userinfo, fragment, `utm_*` et paramètres de tracking (gclid, fbclid, msclkid…) retirés, paramètres triés, `/` final retiré ; non http(s) → `ErrInvalidURL`. Fingerprint = SHA-256 hex de lower(entreprise) + lower(titre) + lower(ville), espaces normalisés, **fixé à la création** (pas recalculé si le titre, l'entreprise ou la ville changent ensuite : choix de simplicité, le recalcul pourrait entrer en collision avec une autre offre).
- `UpsertOffer(ctx, InsertOfferParams)` → `(Offer, created, error)` : normalise l'URL, calcule le fingerprint, sérialise les upserts par `pg_advisory_xact_lock` (pas de doublon ni d'erreur brute sous concurrence). Ne met jamais à jour `kind` (absent de la liste du contrat). `tech` : `nil` = non fourni, `[]` = vider.
- `RetainOffer`, `DiscardOffer`, `ExpireOffer`, `FinishAgentRun` : seules fonctions à appeler pour ces transitions (pas les requêtes `Mark…` brutes) ; `ErrConflict` si l'offre n'est pas `nouvelle` (ou run déjà fini), `ErrNotFound` sinon. Entreprise du retain créée ou retrouvée par `insert … on conflict (name) do update … returning id` (sans course).
- Pagination keyset (le store prend `limit+1` pour détecter la page suivante ; la clé du curseur est celle de la dernière ligne gardée ; encodage opaque à faire côté HTTP) : companies, contacts, applications, interactions, tokens → `AfterID`, id croissant ; agent_runs → `BeforeID`, id décroissant ; offres `sort=score` → `AfterScore` (`offer.ScoreKey()`, -1 sans score) + `AfterID`, ordre `coalesce(score,-1) desc, id desc` ; `sort=recent` → `AfterUpdatedAt` + `AfterID`, ordre `updated_at desc, id desc`.
- PUT : passer les champs optionnels absents à `nil` (ils sont vidés) ; `Status` nil sur une candidature → `a_postuler`.
- Auth : `GetSessionByHash` ignore les sessions expirées ; `GetAPITokenByHash` ignore les jetons révoqués (`ListAPITokens` les liste) ; `CreateUser` attend un hash déjà calculé (argon2id, étape 4) ; `TouchAPIToken` écrit `last_used_at` au plus une fois par minute ; `DeleteExpiredSessions` existe mais rien ne l'appelle encore.
- Dashboard : `ListDueFollowups(ctx, today)` prend la date du jour calculée en Europe/Paris côté Go ; exclut `refus` et `sans_reponse` en plus de `next_action_on <= today`. `ListNewOffersAboveThreshold` (score ≥ `score_min_notification`, 80 par défaut) prend une limite.
- Profil lu et écrit en `[]byte` JSON ; validation contre le schéma à l'étape 5.
- Tests : `TestMain` démarre un conteneur `postgres:19-alpine` par paquet et le termine à la fin. **Fedora/SELinux** : le conteneur Ryuk de testcontainers meurt sans `TESTCONTAINERS_RYUK_CONTAINER_PRIVILEGED=true` ; `make test` l'exporte. La CI lance `go test` directement (Ryuk marche sur `ubuntu-latest`).
- Pas de verrou de session goose : une seule instance de l'API à la fois (sinon `goose.WithSessionLocker`). L'index `(status, score desc)` demandé par §3 existe mais le tri `coalesce(score,-1)` ne l'utilise pas (négligeable pour un utilisateur).

Auth (étape 4) :
- Dépendances : golang.org/x/crypto (argon2), golang.org/x/term (saisie sans écho). Pas de x/time : limiteur maison.
- argon2id, RFC 9106 §4 second jeu recommandé : m=64 MiB, t=3, p=4, sel 16 octets, clé 32 octets, format PHC ; `VerifyPassword` relit les paramètres du hash (évolutifs, bornés au parsing : m ≤ 256 MiB, t ≤ 10, p ≤ 16, sel ≥ 8 octets) ; `subtle.ConstantTimeCompare` ; minimum **15** caractères (norme d'Alain sans double facteur), sans liste de blocage. Au plus 2 vérifications argon2 simultanées (sémaphore), sinon 429 `Retry-After: 1`. Email inconnu vérifié contre un hash factice (même temps, même 401).
- Sessions : 32 octets aléatoires, cookie `__Host-wt_session` (base64url sans padding) `HttpOnly; Secure; SameSite=Strict; Path=/`, 30 jours absolus et 7 jours d'inactivité (`sessions.last_seen_at`, mis à jour au plus une fois par minute) ; SHA-256 du texte en base. Le login purge les sessions expirées et supprime la session déjà présentée. Logout toujours 204 et cookie effacé, même avec une session expirée ou absente (bearer valide sur logout : 403).
- Jetons API : `wt_` + 32 octets base64url, SHA-256 du texte complet en base, non rattachés à un utilisateur ; scopes dédoublonnés et triés ; nom 1..100 caractères, au moins un scope connu (sinon 422) ; révocation idempotente, 404 si id inconnu.
- Middleware d'auth (dans `ChiServerOptions.Middlewares`) : session valide prioritaire sur Bearer ; bearer refusé si l'opération déclare des scopes vides (et `spec_test.go` interdit `bearerAuth: []` dans le contrat) ; Bearer valide mais non autorisé → 403 ; Bearer inconnu ou révoqué → 401 ; `TouchAPIToken` seulement en cas de succès. `auth.FromContext(ctx)` → `auth.Principal{UserID, Email, SessionHash, TokenID, Scopes}`, `IsSession()`.
- CSRF : `http.CrossOriginProtection` (bibliothèque standard) autour du routeur, refus en problem+json. Sans `Sec-Fetch-Site` ni `Origin` (CLI, agent), la requête passe. **Caddy doit conserver le `Host` d'origine** (son défaut), sinon `Origin` ≠ `Host`.
- Rate limit login : fenêtre fixe, 5 tentatives par minute et par IP, toutes tentatives comptées, 429 + `Retry-After` ; IPv6 groupées par /64 (IPv4 mappées ramenées en IPv4) ; pas de plafond global (risque de verrouiller Alain) ; map bornée (nettoyage au-delà de 1024 entrées). IP client = dernière valeur de `X-Forwarded-For` (ajoutée par Caddy, non falsifiable), sinon `RemoteAddr` : suppose l'API joignable uniquement via Caddy.
- Corps limité à 1 MiB ; 404/405 de chi et erreurs de décodage en problem+json.
- Erreurs : `api/internal/http/problem` — dans un handler strict, `return nil, problem.New(status, detail)` ou `problem.Unprocessable(fields...)` (422 avec `errors[]`) ; `problem.Handle` est le `ResponseErrorHandlerFunc` (erreur non typée → 500 générique logué) ; `problem.Write` hors handlers stricts.
- `problem.ErrNotImplemented` → 501 : `api/internal/http/server/notimpl.go` a une ligne par opération pas encore écrite ; à l'étape 5, retirer la ligne et implémenter la méthode dans son fichier de domaine.
- Curseurs : `encodeCursor`/`decodeCursor` (id en base64url) dans `tokens.go`, à généraliser à l'étape 5 ; limite hors 1..200 ou curseur invalide → 400.
- Câblage : `server.New(*store.Store) (http.Handler, error)` ; `/healthz` dans `main.go`. Variables d'env : `DATABASE_URL` (obligatoire), `API_ADDR`.
- Tests : helper partagé `api/internal/testdb` (`Run`, `Reset` qui ne vide que users, sessions, api_tokens : à étendre à l'étape 5).
- Logs `slog` des événements d'auth, sans email, mot de passe, cookie, jeton ni `Authorization` : login réussi (user_id, IP) / refusé / limité, 401/403 du middleware (méthode, chemin, statut, token_id), jeton créé (id, nom, scopes) / révoqué (id).
- Un seul utilisateur garanti par la base (`create unique index users_single on users ((true))`).
- Audit sécu de l'étape 4 (agent secu, 2026-12-09) : rien de critique ni de haut ; points moyens/bas corrigés ci-dessus. Restent : **étape 8 — l'API ne doit faire confiance à `X-Forwarded-For` que parce que seul Caddy la joint (port jamais publié) ; fixer `mem_limit` de `api` ≥ 2 × 64 MiB + marge** ; jetons API sans expiration (révocation seulement) ; `create-user` sans confirmation de saisie ni commande de changement de mot de passe.

Endpoints (étape 5) :
- Dépendance : `github.com/prometheus/client_golang` v1.25.0. Validation par kin-openapi (déjà présent), contrat embarqué (`embedded-spec: true` dans `server.cfg.yaml`, `oapi.GetSpec()`).
- Validation (`server/validate.go`) : `openapi3filter.ValidateRequest` + routeur `legacy` de kin-openapi, branché dans `ChiServerOptions.Middlewares` **après** l'auth (401/403 passent avant 422). Paramètres mal formés, JSON invalide, corps absent, Content-Type inconnu → 400 ; violation du schéma → 422 `errors[{field, message}]` (champ = chemin pointé, ex. `sources.wttj.added`). `oapi-codegen/nethttp-middleware` écarté : il ne distingue pas 400 et 422. `format: uri` et `email` ne sont pas vérifiés par kin-openapi (URL d'offre rattrapée par `NormalizeURL` → 422 `url`).
- Règles : FK inexistante → 422 sur le champ (déduit du nom de contrainte) ; nom d'entreprise en doublon → 409 ; transitions refusées (retain/discard/expire, run déjà fini) → 409 ; raison de discard vide → 422. `PATCH /applications/{id}/status` vers `envoyee` pose `applied_on` = aujourd'hui s'il est vide (lecture puis update, non atomique, acceptable mono-utilisateur). `PATCH /offers/{id}` peut changer `kind` (l'upsert jamais), ignore `status`/`discard_reason`, `tech: []` vide.
- « Aujourd'hui » : `Server.today()` en Europe/Paris, horloge `now` remplaçable dans les tests ; `time/tzdata` importé dans le binaire (image distroless de l'étape 8).
- Curseur : JSON `{i, s, t}` (id, score `ScoreKey` -1 sans score, `updated_at` en µs Unix) en base64url sans padding ; `sort=score` exige `s`, `recent` exige `t` ; curseur d'un autre tri, invalide ou vide, ou limite hors 1..200 → 400. Helpers génériques `pageParams`/`paginate` (`server/pagination.go`). Runs : curseur `BeforeID`. Le front et le CLI renvoient le curseur tel quel, avec le même `sort` et les mêmes filtres.
- Dashboard : `applications_by_status` et `offers_by_status` avec tous les statuts (0 si absent) ; `new_offers` et `due_followups` plafonnés à 50 ; seuil du profil ; `due_followups` hors `refus`/`sans_reponse`.
- `/readyz` (ping base, timeout 2 s, 200 ou 503 problem+json) et `/metrics` (registre propre, collecteurs Go/process, histogramme `http_request_duration_seconds{operation,code}`, `operation` = operationId ou `unknown`) à la racine, sans auth, hors `/api/v1` : jamais routés par Caddy. `/healthz` reste dans `main.go`.
- Pas d'en-tête `Location` sur les 201 (absent du contrat). `duration_months` plafonné à `MaxInt32` à la conversion.
- Jeton agent avec les 5 scopes testé de bout en bout (profile get, offers exists/add/list, runs start/finish, applications list) ; 403 sur companies, contacts, interactions, retain, discard, dashboard, `GET /agent-runs`, `PUT /profile`, tokens.
- Pour le CLI (étape 6) : upsert 201 (créée) / 200 (connue) ; fin de run en double 409 ; 422 avec `errors[]` ; `exists` normalise l'URL côté serveur (l'encoder avec `url.QueryEscape`) ; `--sort recent` → `sort=recent`.
- Pour le front (étape 7) : 422 `errors[].field` = chemin pointé à mapper sur les champs ; « Aujourd'hui » = `/dashboard` + `GET /applications?status=a_postuler` + `GET /agent-runs?limit=1` ; erreurs toujours en `application/problem+json`.
- `GET /offers/exists` avec une URL invalide → 400 (le contrat ne déclare pas 422 ici). Le validateur journalise (`Warn`) une opération absente du contrat puis la laisse passer (inatteignable : chi ne route que le contrat).
- `notimpl.go` est réduit à `package server` (plus aucune opération en 501).

CLI `wt` (étape 6) :
- Bibliothèque standard seulement (`flag`), méthodes brutes du client généré ; renvoie tel quel le JSON de l'API (validation des valeurs faite par l'API → 422 renvoyé en JSON).
- Env obligatoires : `WT_URL` (origine sans `/api/v1`, `/` final toléré ; `http://` refusé sauf boucle locale, pour que le jeton ne circule jamais en clair) et `WT_TOKEN`. Le jeton n'apparaît jamais dans une sortie. `--id` ≤ 0 → erreur d'usage.
- **Étape 8 (déploiement)** :
  - Contexte de build de l'API = racine (`go.mod`), image `gcr.io/distroless/static:nonroot` avec `/api` (entrée) et `/import-v1`. Web : `output: 'standalone'`, `API_BASE_URL` absent au build (sinon le rewrite `/api` serait figé dans l'image).
  - Postgres : `POSTGRES_USER=worktracking` reste superuser (init, `backup.sh`) ; l'API et l'import utilisent `worktracking_app` (NOSUPERUSER, propriétaire de la base), créé par `deploy/postgres-init/10-app-role.sh` **uniquement au premier démarrage** (volume vide). `pg_trgm` et `citext` sont des extensions « trusted » : le propriétaire de la base peut les créer.
  - Sauvegarde : `deploy/backup.sh` (`pg_dump -Fc`, rotation 14 jours, dumps en 600) ; unité `User=worktracking` avec `StateDirectory=worktracking-backups` (`/var/lib/worktracking-backups`), `UMask=0077`, `NoNewPrivileges=yes`. L'utilisateur doit être dans le groupe docker, donc root de fait : `deploy/` doit appartenir à root et ne pas être modifiable par d'autres. Recommandé : une copie hors VPS (chiffrée).
  - Import v1 (ponctuel) : `docker compose -f deploy/compose.yml --env-file deploy/.env run --rm --entrypoint /import-v1 -v /chemin/copie-v1.db:/in/v1.db:ro,z api -sqlite /in/v1.db` (après un premier `make up`, qui applique les migrations). Idempotent par clés naturelles (la k-ième ligne v1 d'une clé ↔ la k-ième ligne v2) ; une ligne modifiée dans v2 après import serait recréée par un second import. Les échanges v1 sans candidature sont ignorés et comptés (décision d'Alain).
- **Étape 9 (agent)** :
  - `claude -p` (doc vérifiée le 2026-12-10) :
    - options `--output-format json --json-schema '<schéma>' --permission-mode dontAsk --allowedTools "<liste>" --no-session-persistence` ;
    - le rapport `{status, summary, added, sources}` arrive dans `.structured_output`. S'il manque, ou si le code de retour n'est pas 0, le run est fermé en `erreur`.
    - À vérifier au premier vrai lancement : la forme exacte de la sortie JSON, et le fait que `dontAsk` refuse bien sans bloquer.
  - Permissions, plus fines que SPEC §8 à la suite de l'audit secu :
    - liste : `WebSearch`, `WebFetch`, `Read(./**)`, `Bash(wt profile get)`, `Bash(wt offers exists *)`, `Bash(wt offers add --data *)`, `Bash(wt offers list *)` ;
    - `Bash(wt offers expire *)` n'est ajouté que le soir ;
    - la liste vit dans `agent/.claude/settings.json`. `run.sh` la relit avec jq pour la passer aussi en `--allowedTools`, car les règles d'un projet non approuvé pourraient être ignorées en `-p`.
  - `wt offers add --data '<json>'` : avec seulement `Bash(wt …)`, l'agent ne peut ni écrire de fichier, ni utiliser de tube, ni de heredoc.
  - Secrets :
    - `run.sh` retire de l'environnement de Claude `DISCORD_WEBHOOK_URL`, `CLAUDE_CODE_OAUTH_TOKEN` et `ANTHROPIC_API_KEY` (`env -u`) ;
    - l'abonnement passe par la connexion de `claude-runner` (`/login`, fichier d'identifiants), pas par une variable ;
    - jeton de l'agent sans `applications:read`, inutile pour `wt`.
  - Risques résiduels :
    - `WT_TOKEN` reste dans l'environnement (`wt` le lit) ;
    - une page piégée pourrait faire écrire `"$WT_TOKEN"` dans une offre, puis lancer un WebFetch vers l'extérieur. Que le filtre `Bash(…)` laisse passer `"$VAR"` n'est pas établi.
    - Options pour aller plus loin : une liste de domaines pour `WebFetch` (casse les pages carrières et les ATS), ou `WT_TOKEN_FILE` dans `wt`.
  - Discord :
    - `allowed_mentions.parse` vide et `flags: 4` (pas d'aperçu) ;
    - `[]()<>` et les caractères de mise en forme sont retirés des titres, entreprises, villes et du résumé ;
    - l'URL du webhook passe par `curl -K <(printf …)`, donc elle n'apparaît pas dans `ps`.
  - Offres à notifier : celles dont l'id dépasse le plus grand id vu avant la passe, au statut `nouvelle`, avec un score supérieur ou égal à `score_min_notification` (80 par défaut).
  - Passe déduite de l'heure si aucun argument n'est donné : avant 11 h = matin, avant 16 h = midi, sinon soir. `run.sh manuel` lance une passe à la main.
  - **Écart à la SPEC** : `OnCalendar=*-*-* 07:30,12:30,18:30` est refusé par systemd, d'où `*-*-* 07,12,18:30` (mêmes horaires).
  - Unité systemd simple (le durcissement a été retiré lors de la simplification) : `EnvironmentFile=/home/claude-runner/.config/stage-hunt/env`, `TimeoutStartSec=45min`.
  - Sources : les API de La bonne alternance et de France Travail demandent une clé ; WebFetch ne peut pas s'en servir, donc l'agent lit leurs pages publiques.
- **Étape 9, décisions d'Alain (2026-12-10)** : l'app tourne sur le même VPS que le Claude Code qui exécute l'agent, et c'est Claude qui va chercher les données (les offres ; « Retenir » crée l'entreprise et la candidature, contacts et échanges restent manuels). Écart à la SPEC (Discord est en « V2 ») : notification Discord **en envoi seul** par webhook, pour avertir Alain. `run.sh` poste à la fin de chaque passage les nouvelles offres au-dessus du seuil et le résumé ; l'URL du webhook est un secret (`DISCORD_WEBHOOK_URL` dans l'`EnvironmentFile` de l'agent sur le VPS, valeur factice seulement dans le repo) ; si la variable est vide, pas d'envoi ; un échec d'envoi ne fait pas échouer le run. Lecture des messages et réponses (bot Discord) : plus tard, après la mise en ligne.
- Succès = 2xx (200 et 201 pour `offers add`) : corps JSON sur stdout + retour à la ligne. Erreur : `{"error","status","problem"}` sur stderr (`error` = `detail` du problem, sinon `title`, sinon la ligne de statut ; `status` 0 pour une erreur réseau ou de saisie ; `problem` null sans corps JSON). Codes de sortie : 0 succès ; 1 erreur API, réseau ou entrée ; 2 syntaxe ou environnement (sans requête réseau). `wt help` : usage en texte sur stdout.
- `runs finish` : seuls `--id` et `--status` obligatoires ; `--sources` doit être du JSON valide. `offers add` : JSON valide ≤ 1 MiB vérifié avant envoi ; réponses lues plafonnées à 4 MiB ; timeout HTTP 30 s ; Ctrl-C annule.
- Commande ajoutée à SPEC §7 : `wt offers expire --id <id>` (passage du soir, §8).
- Tests : paquet `api/apitest` (non `internal`, car `cli/` ne peut pas importer `api/internal/...`) qui expose `Main(m)`, `New(t)` (serveur httptest + utilisateur + login) et `Token(scopes...)` ; importé uniquement par les tests du CLI.
- Usage (pour `agent/CLAUDE.md`, étape 9) :
  ```
  wt profile get
  wt offers exists --url "https://site/offre?id=1"     -> {"exists":true,"offer":{...}}
  wt offers add --json offre.json                       -> {"created":true,"offer":{...}}
  echo '{"url":"…","title":"…","company_name":"…","kind":"stage","source":"wttj","score":80,"score_reason":"…"}' | wt offers add --json -
  wt offers list --status nouvelle --min-score 70 --sort recent --limit 50 [--kind stage|alternance] [--q texte] [--cursor <next_cursor>]
  wt offers expire --id 12
  wt runs start --kind matin                            -> run complet, "id" au premier niveau
  wt runs finish --id 7 --status ok --summary "texte" --sources '{"wttj":{"seen":10,"added":2}}' --added 2 [--error "texte"]
  ```

Front (étape 7) :
- Dépendance : `@tanstack/react-query` 5.108.7 (exacte). Pas d'outillage de test de composants (la norme projet v1 l'écarte) : tests de logique pure en `node --test` (mapping profil, erreurs 422, filtres, pagination, CSP, dates, URL, raison d'écart). `tsconfig` : `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions` (pour que `node --test` importe les `.ts`) ; les modules testés s'importent en relatif avec l'extension `.ts`, l'alias `@/` seulement pour des imports de types.
- Organisation : `src/features/<domaine>/` (vues, hooks, logique + tests), `src/components/{ui,layout}/`, un CSS par composant dans `src/assets/css/`, groupe de routes `src/app/(app)/` pour les pages connectées. UI : `Button` (`pending`), `Field` (render-prop label/aide/erreur), `Checkbox`, `Notice`, `Badge`, `ListEditor`, `LoadMore`, `QueryState`, `PageHeader`, `AppNav`, `Providers` ; classes `.page`, `.control`.
- Données : chargées côté client uniquement ; `useInfiniteQuery` pour les listes (modèle : `features/offres/hooks.ts`) ; `staleTime` 30 s, pas de refetch au focus, retry seulement sur 5xx. `unwrap` (`lib/api/request.ts`) lève une `ApiError` (`status`, `fields`, `retryAfter`) ; `errorMessage`/`errorsUnder` (`lib/api/errors.ts`) ; `nextPageParam`/`flattenPages` (`lib/pagination.ts`) ; `lib/format.ts`, `lib/labels.ts`, `safeHttpUrl` (`lib/url.ts`, http/https seulement). Clés TanStack : `['offers','list',filters]`, `['dashboard']`, `['applications']`, `['profile']`, `['agent-runs','list']` ; retain invalide `dashboard` et `applications`.
- Auth : `src/proxy.ts` (cookie absent → 307 vers `/connexion`, la vraie vérification reste dans l'API) ; tout 401 de l'API (sauf login) → `/connexion` (middleware du client) ; déconnexion = vider le cache puis `/connexion` ; pas de paramètre de retour après connexion (arrivée sur `/`, Aujourd'hui).
- `client.ts` : base vide (même origine), partie serveur supprimée (`API_BASE_URL` ne sert plus qu'au rewrite de dev).
- Dev : rewrite `/api/:path*` → `${API_BASE_URL}/api/:path*` seulement si `API_BASE_URL` est défini (évalué au `next dev`/`build`) ; en prod, Caddy route `/api/*`. Le rewrite transmet `Origin`, `Cookie`, `Sec-Fetch-Site` et renvoie `Set-Cookie`. `__Host-wt_session` (`Secure`) accepté sur `http://localhost` par Chrome et Firefox, pas Safari.
- CSP stricte à nonce posée par `proxy.ts` (`unsafe-eval` seulement en dev, pas de `upgrade-insecure-requests` pour garder `http://localhost`) → tout le front est rendu dynamiquement (`await connection()` dans le layout racine). Autres en-têtes dans `next.config.mjs`. HSTS à poser par Caddy (étape 8) ; Caddy doit transmettre `Host`, `Sec-Fetch-Site`, `X-Forwarded-Proto` (défaut).
- Offres : filtres en état local (pas dans l'URL), statut `nouvelle` et tri score par défaut, 20 par page ; Retenir met à jour le cache et affiche un lien vers `/candidatures/{id}` ; Écarter : formulaire dans la carte, choix rapides, raison envoyée « Choix : précision », « Autre » exige une précision.
- Profil : validation client en plus de l'API (début `AAAA-MM` requis, fin ≥ début, seuil entier 0..100) ; 422 affichées sous le champ (chemin pointé) ou dans le résumé ; éléments de liste vides retirés à l'envoi.
- `web/AGENTS.md` (créé par `next dev`) commité, comme en v1.
- Passe B :
  - Kanban : toutes les candidatures chargées (200 par page, 20 pages au plus, `collectPages`) puis regroupées côté client (`groupByStatus`) ; pas de glisser-déposer : `select` « Nouveau statut » + bouton « Déplacer » par carte ; `PATCH …/status` optimiste avec retour arrière, focus rendu à la carte, annonce `LiveRegion` ; filtre « Afficher » par statut ; badge « À faire » si `next_action_on` est dû (date de Paris, `todayInParis`/`isDue`).
  - Fiches Entreprise et Contact : candidatures et contacts liés filtrés côté client à partir des listes complètes (pas d'endpoints imbriqués ni de jointures dans le contrat).
  - Suppression : confirmation en ligne non bloquante (`ConfirmDelete`, pas de `window.confirm`). PUT d'une candidature : `offer_id` conservé (un champ absent est vidé). 409 sur le nom d'une entreprise affiché sous le champ.
  - Invalidations : candidature créée/modifiée/déplacée → `applications` + `dashboard` ; supprimée → + `interactions` ; entreprise supprimée → toutes les racines (`invalidateRoots`) ; échange → `interactions`.
  - `isApiError` (par `name` et `status`) remplace `instanceof ApiError` : en dev Turbopack, deux spécificateurs (`./errors.ts` et `@/lib/api/errors`) donnaient deux instances de la classe → la connexion affichait une erreur générique sur un 401.
  - CSP en dev : `style-src 'self' 'unsafe-inline'` sans nonce (les outils de dev de Next injectent des styles sans nonce) ; prod inchangée.
  - Écart avec la v1 (voulu par SPEC §4) : un échange a toujours une candidature (`application_id` obligatoire). **Étape 8, import v1** : décider quoi faire des échanges v1 rattachés seulement à un contact (les ignorer en le signalant dans le rapport d'import, le plus simple).
- Passe C :
  - Aujourd'hui : offres au-dessus du seuil et relances dues (`due_followups`) issues du dashboard ; « À postuler » filtré côté client sur la liste complète ; noms d'entreprise recomposés côté client (`useAllCompanies`) ; dernier passage de l'agent ; 7 cartes de statut menant à `/candidatures` (sans filtre : la page n'a pas de filtre par URL). Pas de graphique (le dashboard ne fournit aucune série).
  - Réglages : jetons API (liste, création avec les 5 scopes de l'agent pré-cochés dans l'ordre de `ALL_SCOPES`, révocation). Le secret n'est affiché qu'une fois : état local de la vue, jamais dans le cache TanStack (mutation `gcTime: 0`, seule `['tokens']` est invalidée) ; « Copier » via Clipboard API, repli `execCommand`, sinon message.
  - Manques du contrat (assumés, rien d'inventé) : pas d'expiration de jeton, pas de changement de mot de passe ni de gestion des sessions, pas de séries temporelles, pas de jointures.
- Refonte visuelle : charte `docs/standards/design-v2.md` (cockpit sombre, accent indigo `#8585f6`, une couleur + icône par statut et tranche de score, avatars d'entreprise, barre latérale / barre du bas). Icônes : `lucide-react` (validé par Alain), importées une par une. Pas de style en ligne (CSP) : couleurs dynamiques par classes de ton, `data-*` ou attributs SVG.
- Accessibilité : `LiveRegion` (`role="status"` toujours dans le DOM, seul le texte change) pour les annonces ; zone d'annonce de `OffersView` (indépendante de la liste) qui reçoit le focus après Retenir/Écarter ; focus rendu au bouton Écarter après Annuler, à l'élément voisin ou à « Ajouter » après « Retirer » ; boutons d'action avec le titre de l'offre dans `aria-label` ; navigation sur une ligne défilante en mobile. HSTS (`max-age=31536000`, sans `includeSubDomains`) posé par Next en production seulement.
- À vérifier dans un navigateur (rien n'y a été testé) : connexion et cookie sur `localhost:3000`, 401/422/429, offres (filtres, « Charger plus », Retenir, Écarter, 409), profil, activité, focus et annonces au lecteur d'écran, rendu à 360px et 1280px, champ mois sur Firefox, console sans erreur CSP.

Refonte visuelle (étape 7) :
- Méthode : un agent « socle » (tokens, `lucide-react` 1.89.0, `AppShell` avec barre latérale ≥ 768 px et barre du bas + feuille « Plus » en `<dialog>` en dessous, composants `StatTile`, `ScoreRing`/`ScoreBar`, `CompanyAvatar`, `StatusBadge` générique, `EmptyState`, `Skeleton`, `ButtonLink`, `Icon`), puis 10 agents de page en parallèle, chacun limité à `features/<page>/` + ses CSS. Leçon : deux agents ont écrit le même `RunCard.css` (Aujourd'hui et Activité) → la carte d'Aujourd'hui s'appelle `TodayRun` (`today-run*`). Toujours préfixer les classes par le composant et vérifier les doublons de CSS avant de commiter.
- Pleine largeur : pas de `max-width` ni de centrage sur `.page` ; grilles `.grid-cards`/`.grid-tiles` en `auto-fill` (`--grid-card-min` 17rem).
- Scroll minimal (demande d'Alain, `03ea7c9`..`66b1372`) : tokens d'espacement resserrés, `PageHeader` sur une ligne (description masquée sous 768px) ; dès 1280px les fiches passent en deux colonnes (Aujourd'hui en trois) ; listes liées limitées à 5 avec « Voir les n autres » ; formulaires Modifier/Ajouter/Créer repliés derrière un bouton (`aria-expanded`, focus au premier champ, retour au déclencheur, confirmation annoncée par `LiveRegion`) ; lettre de motivation, erreur d'un passage, cartes Profil « Ailleurs »/« Exclusions » repliées (ouvertes d'office en cas d'erreur 422) ; filtres Offres repliés sous 1024px (`::details-content`) ; kanban à 7 colonnes sans défilement horizontal dès 1024px, colonnes défilantes focusables seulement si elles débordent. Écarts assumés : Aujourd'hui a 4 tuiles ; Entreprises a sa propre `CompanyCard` ; Contacts utilise `EntityList` ; « Envoyée le » n'est plus sur les cartes du kanban (seulement sur la fiche) ; aperçu en puces du Profil retiré (doublon de `ListEditor`, donc plus d'avatars d'entreprise sur le Profil).
- Socle : une seule fonction de date relative, `formatRelative` (`lib/format.ts`, espaces insécables dans la sortie) ; `StatTile` accepte une valeur texte et affiche « — » (« indisponible » pour les lecteurs d'écran) quand la requête a échoué ; la feuille « Plus » se ferme au passage à 768px. Restes connus : pas de frise de progression sur la fiche candidature ; `_global-error.html` de Next contient des styles en ligne (page interne de Next, bloquée par la CSP de prod) ; rien n'a encore été vérifié dans un navigateur (rendu 1280×800 et 360px à contrôler).

Incohérences relevées dans SPEC.md :
- §0 « commits poussés régulièrement » : remplacé par « pas de push » (règle d'Alain).
- §5 range « Santé : `/healthz`, `/readyz`, `/metrics` » sous le préfixe `/api/v1`, mais §9 dit que Caddy route `/api/*` et ne route pas `/metrics`. Interprétation retenue (à appliquer à l'étape 2) : ces trois routes à la racine de l'API, hors `/api/v1`, donc jamais exposées par Caddy. Pour l'instant healthz est sous `/api/v1/healthz`.
- §5 parle de patcher « score, notes… » sur une offre, mais la table `offers` de §3 n'a pas de colonne `notes` : pas de `notes` sur les offres.
- §8 demande que le passage du soir « vérifie les offres expirées » sans endpoint en §5 : ajout de `POST /offers/{id}/expire` (scope `offers:write`).
- §9 demande `SESSION_SECRET` dans `.env.example`, alors que les sessions de §1/§3 sont des jetons aléatoires stockés hachés : aucun secret de signature n'est nécessaire. **Retiré** (étape 4).

## Bloquants pour Alain

- `deploy/.env` ne contient plus que deux variables : `POSTGRES_PASSWORD` et `POSTGRES_APP_PASSWORD` (`openssl rand -hex 32`). `deploy/.env.example` (fichier d'Alain, non suivi par git) peut être réduit à ces deux lignes.
- **Mise à jour du VPS** après cette tâche : suivre « Mise à jour » du README, qui copie aussi `agent/poll.sh` et active `stage-hunt-poll.timer` ; recompiler `wt` (`backend/cli/` a changé). Sans ce timer, le bouton « Lancer une recherche » reste en attente puis affiche l'avertissement.
- **Déploiement VPS** : suivre le README (« Installation sur le VPS »). Au premier `systemctl start stage-hunt.service`, vérifier dans `journalctl -u stage-hunt` qu'aucune permission n'est refusée par erreur, et que le run apparaît dans Activité.
- Optionnel : `sudo dnf install postgresql` pour avoir `psql` sur l'hôte (sinon `docker compose -f deploy/compose.dev.yml exec postgres psql -U worktracking`).

## Comment lancer

Prérequis : Go (n'importe quelle version récente : `GOTOOLCHAIN=auto` télécharge 1.27.5), Node ≥ 22.18, Docker + Compose, `golangci-lint` v2.16.0 (`GOTOOLCHAIN=go1.27.5 go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0`).

```sh
cp deploy/.env.example deploy/.env      # puis remplacer les valeurs factices
make dev-db                             # Postgres 19 sur 127.0.0.1:5432 (make dev-db-down pour arrêter)
DATABASE_URL="postgres://worktracking:<mot de passe de deploy/.env>@127.0.0.1:5432/worktracking?sslmode=disable" \
  GOTOOLCHAIN=auto go run ./api/cmd/api # API sur 127.0.0.1:8080 (API_ADDR pour changer), migre au démarrage
API_BASE_URL=http://127.0.0.1:8080 npm --prefix web run dev   # front sur http://localhost:3000 (proxy /api vers l'API)
make gen                                # régénère Go + TS depuis openapi/openapi.yaml (à lancer après chaque modif du contrat)
make lint                               # golangci-lint + eslint + tsc
make test                               # go test (testcontainers : Docker requis) + node --test
make build                              # bin/api + bin/wt + bin/import-v1 (statiques) + build Next
make up / make down / make logs        # stack de prod (deploy/compose.yml + deploy/.env)
```

Dans le sandbox de Claude Code : les commandes `docker` (et plus tard les tests testcontainers) doivent tourner hors sandbox ; lancer le lint avec `GOLANGCI_LINT_CACHE=$TMPDIR/glc`.
