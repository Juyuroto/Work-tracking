# Work-tracking

Suivi d'une recherche de stage et d'alternance. Un agent Claude Code trouve et note les offres trois fois par jour. L'app sert à trier ces offres, puis à suivre les candidatures, les entreprises, les contacts et les échanges.

## Structure

- `openapi/openapi.yaml` : le contrat de l'API, qui fait référence. `make gen` régénère le code Go et TypeScript.
- `api/` : l'API en Go (chi, pgx, sqlc). Ses migrations goose s'appliquent au démarrage.
- `web/` : le front Next.js, en TypeScript.
- `cli/wt/` : `wt`, le CLI de l'agent.
- `agent/` : l'agent de veille, à copier sur le VPS.
- `deploy/` : compose de prod (Caddy, API, web, Postgres), Caddyfile et sauvegarde.
- `scripts/import_v1.go` : l'import de la base SQLite de la v1.

## Développement

Il faut Go (`GOTOOLCHAIN=auto` télécharge la bonne version), Node ≥ 22.18, Docker avec Compose et `golangci-lint` v2.16.0.

```sh
cp deploy/.env.example deploy/.env      # puis remplacer les valeurs factices
make dev-db                             # Postgres sur 127.0.0.1:5432 (make dev-db-down pour l'arrêter)
DATABASE_URL="postgres://worktracking:<mot de passe>@127.0.0.1:5432/worktracking?sslmode=disable" \
  GOTOOLCHAIN=auto go run ./api/cmd/api # API sur 127.0.0.1:8080
API_BASE_URL=http://127.0.0.1:8080 npm --prefix web run dev   # front sur http://localhost:3000
make gen                                # après chaque modification du contrat
make lint
make test                               # Docker requis (testcontainers)
make build                              # bin/api, bin/wt, bin/import-v1 et build Next
```

## Déploiement sur le VPS

### 1. L'app

Il faut Docker avec Compose, `git`, `make`, `jq` et `curl`. Le dépôt vit dans `/opt/worktracking` et appartient à root.

```sh
sudo git clone <url du dépôt> /opt/worktracking && cd /opt/worktracking
sudo cp deploy/.env.example deploy/.env && sudo chmod 600 deploy/.env
sudoedit deploy/.env
sudo make up
```

Dans `deploy/.env` :
- `BIND_ADDR` : l'interface où Caddy écoute (127.0.0.1, l'IP du VPN, etc.) ;
- `DOMAIN` : le nom servi ;
- `POSTGRES_PASSWORD` et `POSTGRES_APP_PASSWORD` : génère-les avec `openssl rand -hex 32`. Ils sont insérés tels quels dans une URL.

Le nom doit pointer vers `BIND_ADDR`, sur le VPS comme sur ton poste : DNS interne, ou une ligne `<BIND_ADDR> <DOMAIN>` dans `/etc/hosts`.

Crée ensuite ton compte (le mot de passe est demandé deux fois) :

```sh
sudo docker compose -f deploy/compose.yml --env-file deploy/.env run --rm api create-user -email <ton email>
```

Pour reprendre les données de la v1, travaille sur une copie de sa base SQLite. L'import est idempotent :

```sh
sudo docker compose -f deploy/compose.yml --env-file deploy/.env run --rm --entrypoint /import-v1 \
  -v /chemin/copie-v1.db:/in/v1.db:ro,z api -sqlite /in/v1.db
```

### 2. Le certificat

Caddy signe son certificat avec sa propre autorité (`tls internal`). Récupère la racine :

```sh
sudo docker compose -f deploy/compose.yml --env-file deploy/.env exec caddy \
  cat /data/caddy/pki/authorities/local/root.crt > caddy-root.crt
```

Installe-la à deux endroits :
- dans le magasin système du VPS, pour que `wt` accepte la connexion :
  - Debian ou Ubuntu : copie-la dans `/usr/local/share/ca-certificates/worktracking.crt`, puis lance `sudo update-ca-certificates` ;
  - Fedora ou RHEL : `sudo trust anchor caddy-root.crt` ;
- dans le navigateur de ton poste.

### 3. L'agent

1. Dans l'app, page Réglages, crée un jeton avec les scopes `offers:write`, `offers:read`, `profile:read` et `runs:write`. L'agent n'a pas besoin de `applications:read`.
2. Installe `wt`. Le binaire est statique : compile-le sur ton poste avec `make build`, puis copie `bin/wt` vers `/usr/local/bin/wt`, en mode 0755.
3. Copie l'agent et crée son fichier d'environnement :

   ```sh
   sudo install -d -o claude-runner -g claude-runner -m 0700 /home/claude-runner/agents/stage-hunt
   sudo cp -r agent/. /home/claude-runner/agents/stage-hunt/
   sudo chown -R claude-runner:claude-runner /home/claude-runner/agents/stage-hunt
   sudo install -d -m 0700 /etc/stage-hunt
   sudo install -m 0600 agent/stage-hunt.env.example /etc/stage-hunt/env
   sudoedit /etc/stage-hunt/env
   ```

   Ce fichier appartient à root : systemd le lit avant de passer à `claude-runner`, et l'agent ne peut pas le modifier. Mets-y :
   - `WT_URL=https://<DOMAIN>` ;
   - `WT_TOKEN` : le jeton créé à l'étape 1 ;
   - `DISCORD_WEBHOOK_URL` : laisse-le vide pour ne recevoir aucune notification.

   Claude utilise ton abonnement via la connexion de `claude-runner`. Si elle n'est pas faite, lance `claude` sous `claude-runner`, puis `/login`. Ne mets pas `CLAUDE_CODE_OAUTH_TOKEN` dans ce fichier : une variable d'environnement serait lisible par les commandes de l'agent. `run.sh` retire aussi de l'environnement de Claude `ANTHROPIC_API_KEY`, qui ferait facturer l'API, ainsi que le webhook. Vérifie enfin le `~/.claude/settings.json` de `claude-runner` : ses `permissions.allow` s'ajoutent à celles de l'agent et ne doivent pas les élargir.

4. Active les passes, puis lance la première à la main :

   ```sh
   sudo cp agent/systemd/stage-hunt.service agent/systemd/stage-hunt.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now stage-hunt.timer
   sudo systemctl start --no-block stage-hunt.service
   journalctl -u stage-hunt -f
   ```

   Le run apparaît dans la page Activité. Les passes ont lieu à 7 h 30, 12 h 30 et 18 h 30, avec jusqu'à 10 minutes de décalage.

### 4. La sauvegarde

`deploy/backup.sh` fait un `pg_dump` chaque nuit et garde 14 jours, dans `/var/lib/worktracking-backups`. Le script tourne sous un utilisateur `worktracking`, membre du groupe docker et capable de lire `deploy/.env` (`root:worktracking`, mode 640).

```sh
sudo useradd --system --no-create-home --groups docker worktracking
sudo chgrp worktracking deploy/.env && sudo chmod 640 deploy/.env
sudo cp deploy/systemd/worktracking-backup.service deploy/systemd/worktracking-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now worktracking-backup.timer
```

Garde aussi une copie chiffrée hors du VPS.

### 5. La sécurité

- `claude-runner` ne doit pas être dans le groupe docker.
- Interdis-lui les ports internes des conteneurs : `nft add rule inet filter output meta skuid "claude-runner" tcp dport { 3000, 5432, 8080 } reject`. La règle doit persister au redémarrage.

## Mise à jour

```sh
cd /opt/worktracking && sudo git pull && sudo make up
```

Les migrations s'appliquent au démarrage de l'API. Pour `wt` et l'agent, recopie `bin/wt` et `agent/` comme au premier déploiement. Reconstruis les images au moins une fois par mois pour récupérer les correctifs des images de base : `sudo docker compose -f deploy/compose.yml --env-file deploy/.env build --pull`, puis `sudo make up`.
