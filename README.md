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

Toute la config tient dans un seul fichier, `deploy/.env` :

```sh
apt install git make jq curl openssl
git clone https://github.com/Juyuroto/Work-tracking.git /opt/worktracking
cd /opt/worktracking
cat > deploy/.env <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 32)
POSTGRES_APP_PASSWORD=$(openssl rand -hex 32)
ADMIN_EMAIL=ton-email@example.com
ADMIN_PASSWORD=ton-mot-de-passe-de-15-caracteres-minimum
WT_TOKEN=wt_$(openssl rand -hex 32)
DISCORD_WEBHOOK_URL=
EOF
chmod 600 deploy/.env
nano deploy/.env
make up
```

Dans `nano`, remplace `ADMIN_EMAIL` et `ADMIN_PASSWORD` par tes identifiants. Tu peux aussi coller l'URL de ton webhook Discord, ou la laisser vide. Pas d'espace, de guillemet, de `$` ni de `#` dans les valeurs.

Au démarrage, l'API crée ton compte et le jeton de l'agent (`WT_TOKEN`) à partir de ce fichier. Pour changer ton mot de passe, modifie `ADMIN_PASSWORD` puis relance `make up`.

Pour reprendre les données de la v1, fais d'abord une copie de sa base SQLite, puis lance l'import sur cette copie. L'import peut être relancé sans créer de doublons :

```sh
docker compose -f deploy/compose.yml --env-file deploy/.env run --rm --entrypoint /import-v1 \
  -v /chemin/copie-v1.db:/in/v1.db:ro api -sqlite /in/v1.db
```

### 2. Ouvrir l'app depuis ton PC

Par défaut, l'app n'écoute que sur `127.0.0.1` du VPS. Deux façons de l'ouvrir :

- **Sur l'IP du VPS**, depuis ton réseau ou ton VPN : ajoute ces deux lignes à `deploy/.env`, relance `make up`, puis ouvre `http://<IP du VPS>:3000` :
  ```sh
  WEB_BIND=0.0.0.0
  APP_ORIGIN=http://<IP du VPS>:3000
  ```
  `WEB_BIND=0.0.0.0` fait écouter l'app sur toutes les interfaces : `localhost:3000` et `<IP du VPS>:3000` répondent tous les deux. `APP_ORIGIN` est l'adresse exacte que tu tapes dans le navigateur, avec l'IPv4 de la machine (`ip -4 a`) : sur une autre adresse en HTTP, la connexion est refusée (`localhost` reste accepté). Docker contourne le pare-feu de la VM : ne mets `0.0.0.0` que si la VM n'a pas d'interface publique, sinon mets son IP privée dans `WEB_BIND`. L'app est en HTTP simple : le cookie de session circule en clair sur ce réseau, garde-la derrière ton VPN.
- **Par un tunnel SSH**, sans rien changer :
  ```sh
  ssh -L 3000:localhost:3000 <utilisateur>@<IP du VPS>
  ```
  Ouvre ensuite `http://localhost:3000` et garde ce terminal ouvert tant que tu utilises l'app.

Utilise Chrome ou Firefox.

### 3. L'agent

L'agent lit le même `deploy/.env` : il n'a pas de config à lui.

1. Installe `wt`. Tu n'as pas besoin de Go sur le VPS :
   ```sh
   docker run --rm -v /opt/worktracking:/src -w /src/backend -e CGO_ENABLED=0 golang:1.27-alpine go build -buildvcs=false -o /src/bin/wt ./cli/wt
   install -m 0755 bin/wt /usr/local/bin/wt
   (set -a; . deploy/.env; WT_URL=http://127.0.0.1:8080 wt profile get)
   ```
   La dernière ligne doit afficher ton profil.
2. Copie l'agent :
   ```sh
   install -d -o claude-runner -g claude-runner -m 0700 /home/claude-runner/agents/stage-hunt
   cp -r agent/. /home/claude-runner/agents/stage-hunt/
   chown -R claude-runner:claude-runner /home/claude-runner/agents/stage-hunt
   ```
3. Connecte Claude à ton abonnement, si ce n'est pas déjà fait : `su - claude-runner`, puis `claude` et `/login`.
4. Active les passes, qui tournent à 7 h 30, 12 h 30 et 18 h 30 :
   ```sh
   cp agent/systemd/stage-hunt*.service agent/systemd/stage-hunt*.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl enable --now stage-hunt.timer stage-hunt-poll.timer
   systemctl start --no-block stage-hunt.service
   journalctl -u stage-hunt -f
   ```
   Pour suivre une passe pendant qu'elle tourne, lance `systemctl status stage-hunt.service`. Le résultat apparaît aussi dans la page Activité.

   `stage-hunt-poll.timer` regarde toutes les 2 minutes si tu as cliqué sur « Lancer une recherche » dans l'app. Si oui, il lance une passe `manuel`. Un verrou empêche deux passes de tourner en même temps. Pour la suivre : `journalctl -u stage-hunt-poll -f`.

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
cp agent/CLAUDE.md agent/run.sh agent/poll.sh /home/claude-runner/agents/stage-hunt/
cp -r agent/.claude /home/claude-runner/agents/stage-hunt/
chown -R claude-runner:claude-runner /home/claude-runner/agents/stage-hunt
cp agent/systemd/stage-hunt*.service agent/systemd/stage-hunt*.timer /etc/systemd/system/ && systemctl daemon-reload
systemctl enable --now stage-hunt-poll.timer
```

Les migrations s'appliquent au démarrage de l'API. Recompile `wt` seulement si `backend/cli/` a changé.
