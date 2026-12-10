# Work-tracking

Suivi d'une recherche de stage et d'alternance. Un agent Claude Code trouve et note les offres trois fois par jour. L'app sert à trier ces offres, puis à suivre les candidatures, les entreprises, les contacts et les échanges.

## Structure

- `backend/` : tout le Go (un seul module, `backend/go.mod`).
  - `openapi/openapi.yaml` : le contrat de l'API, qui fait référence. `make gen` régénère le code Go et TypeScript.
  - `api/` : l'API (chi, pgx, sqlc). Ses migrations goose s'appliquent au démarrage.
  - `cli/wt/` : `wt`, le CLI de l'agent.
  - `scripts/import_v1.go` : l'import de la base SQLite de la v1.
- `frontend/` : le front React avec Next.js, en TypeScript.
- `agent/` : l'agent de veille, à copier sur le VPS.
- `deploy/` : compose de prod (Postgres, API, front, sur 127.0.0.1) et sauvegarde.

## Développement

Il faut Go (`GOTOOLCHAIN=auto` télécharge la bonne version), Node ≥ 22.18, Docker avec Compose et `golangci-lint` v2.16.0.

```sh
printf 'POSTGRES_PASSWORD=dev\nPOSTGRES_APP_PASSWORD=dev\n' > deploy/.env
make dev-db                             # Postgres sur 127.0.0.1:5432 (make dev-db-down pour l'arrêter)
DATABASE_URL="postgres://worktracking:<mot de passe>@127.0.0.1:5432/worktracking?sslmode=disable" \
  GOTOOLCHAIN=auto go -C backend run ./api/cmd/api # API sur 127.0.0.1:8080
API_BASE_URL=http://127.0.0.1:8080 npm --prefix frontend run dev   # front sur http://localhost:3000
make gen                                # après chaque modification du contrat
make lint
make test                               # Docker requis (testcontainers)
make build                              # bin/api, bin/wt, bin/import-v1 et build Next
```

## Installation sur le VPS

Tout tourne sur le VPS et n'écoute que sur `127.0.0.1`. Tu ouvres l'app depuis ton PC par un tunnel SSH. Les commandes sont à lancer en root.

Prérequis :
- Docker avec Compose, installé depuis le dépôt officiel (https://docs.docker.com/engine/install/debian/) ;
- un utilisateur `claude-runner`, qui fait tourner l'agent et n'est pas dans le groupe docker.

### 1. L'app

```sh
apt install git make jq curl openssl
git clone https://github.com/Juyuroto/Work-tracking.git /opt/worktracking
cd /opt/worktracking
cat > deploy/.env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
POSTGRES_APP_PASSWORD=$(openssl rand -hex 32)
EOF
chmod 600 deploy/.env
make up
docker compose -f deploy/compose.yml --env-file deploy/.env run --rm api create-user -email <ton email>
```

`create-user` demande le mot de passe deux fois.

Pour reprendre les données de la v1, fais d'abord une copie de sa base SQLite, puis lance l'import sur cette copie. L'import peut être relancé sans créer de doublons :

```sh
docker compose -f deploy/compose.yml --env-file deploy/.env run --rm --entrypoint /import-v1 \
  -v /chemin/copie-v1.db:/in/v1.db:ro api -sqlite /in/v1.db
```

### 2. Ouvrir l'app depuis ton PC

```sh
ssh -L 3000:localhost:3000 <utilisateur>@<IP du VPS>
```

Ouvre ensuite `http://localhost:3000` et garde ce terminal ouvert tant que tu utilises l'app. Utilise Chrome ou Firefox : Safari refuse le cookie de session en http.

### 3. L'agent

1. Dans l'app, page Réglages, crée un jeton avec les scopes `offers:write`, `offers:read`, `profile:read` et `runs:write`.
2. Installe `wt`. Tu n'as pas besoin de Go sur le VPS :
   ```sh
   docker run --rm -v /opt/worktracking:/src -w /src/backend -e CGO_ENABLED=0 golang:1.27-alpine go build -buildvcs=false -o /src/bin/wt ./cli/wt
   install -m 0755 bin/wt /usr/local/bin/wt
   ```
3. Copie l'agent et crée son fichier de config :
   ```sh
   install -d -o claude-runner -g claude-runner -m 0700 /home/claude-runner/agents/stage-hunt /home/claude-runner/.config/stage-hunt
   cp -r agent/. /home/claude-runner/agents/stage-hunt/
   cp agent/stage-hunt.env.example /home/claude-runner/.config/stage-hunt/env
   chown -R claude-runner:claude-runner /home/claude-runner/agents/stage-hunt /home/claude-runner/.config/stage-hunt
   chmod 600 /home/claude-runner/.config/stage-hunt/env
   nano /home/claude-runner/.config/stage-hunt/env
   ```
   Dans ce fichier :
   - garde `WT_URL=http://127.0.0.1:8080` ;
   - mets le jeton dans `WT_TOKEN` ;
   - mets l'URL de ton webhook Discord dans `DISCORD_WEBHOOK_URL`, ou laisse-la vide.

   Vérifie que tout répond : `(set -a; . /home/claude-runner/.config/stage-hunt/env; wt profile get)`.
4. Connecte Claude à ton abonnement, si ce n'est pas déjà fait : `su - claude-runner`, puis `claude` et `/login`.
5. Active les passes, qui tournent à 7 h 30, 12 h 30 et 18 h 30 :
   ```sh
   cp agent/systemd/stage-hunt.service agent/systemd/stage-hunt.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl enable --now stage-hunt.timer
   systemctl start --no-block stage-hunt.service
   journalctl -u stage-hunt -f
   ```
   Pour suivre une passe pendant qu'elle tourne, lance `systemctl status stage-hunt.service`. Le résultat apparaît aussi dans la page Activité.

### 4. La sauvegarde (facultatif)

`deploy/backup.sh` fait un `pg_dump` chaque nuit et garde 14 jours de sauvegardes dans `/var/lib/worktracking-backups` :

```sh
useradd --system --no-create-home --groups docker worktracking
chgrp worktracking deploy/.env && chmod 640 deploy/.env
cp deploy/systemd/worktracking-backup.service deploy/systemd/worktracking-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now worktracking-backup.timer
```

## Mise à jour

```sh
cd /opt/worktracking && git pull && make up
cp agent/CLAUDE.md agent/run.sh /home/claude-runner/agents/stage-hunt/
cp -r agent/.claude /home/claude-runner/agents/stage-hunt/
chown -R claude-runner:claude-runner /home/claude-runner/agents/stage-hunt
```

Les migrations s'appliquent au démarrage de l'API. Recompile `wt` seulement si `backend/cli/` a changé.
