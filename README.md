# Work-Tracking

Suivi de ma recherche de stage et d'alternance :

- **Offres** : les annonces du domaine choisi, trouvées sur le web par un agent Claude, à trier (enregistrer, postuler, écarter) avec leur statut et mes notes.
- **Contacts** : mes contacts en entreprise.

Stack : backend Python / FastAPI (données en fichiers JSON), frontend React / Vite servi par nginx, Docker Compose.

## Lancer

```sh
docker compose up -d --build
```

L'app est sur `http://localhost:3000`. Elle n'a pas de connexion : ne l'ouvre que sur ta machine ou ton VPN.

Variables facultatives, dans un `.env` à côté de `docker-compose.yml` :

| Variable | Défaut | Rôle |
|---|---|---|
| `WEB_BIND` | `127.0.0.1` | adresse d'écoute de l'app ; `0.0.0.0` pour l'ouvrir par l'IP de la machine |
| `WEB_PORT` | `3000` | port de l'app |
| `API_PORT` | `8000` | port de l'API, publié sur `127.0.0.1` seulement, pour l'agent |
| `TZ` | `Europe/Paris` | fuseau du backend |

Mise à jour : `git pull && docker compose up -d --build`.

## Données

Elles sont dans le volume Docker `worktracking_data` (`offres.json`, `contacts.json`, `recherche.json`).

Sauvegarde :

```sh
docker run --rm -v worktracking_data:/data -v "$PWD":/backup alpine tar czf /backup/worktracking-data.tgz -C /data .
```

## Agent de veille

L'agent (`agent/`) tourne sur la même machine que l'app, avec Claude Code connecté sous l'utilisateur `claude`. Il lit la recherche (domaine, type, lieux, mots-clés) saisie dans l'app, cherche les offres sur le web avec WebSearch et WebFetch seulement, puis les envoie à l'API (`/api/agent/passe`). Les doublons sont ignorés.

- `poll.sh` : lancé toutes les 2 min par `stage-hunt-poll.timer`. Il lance une passe si « Lancer une recherche » a été cliqué, ou si la dernière passe date de plus que la fréquence choisie dans « Ma recherche » (8 h par défaut, « Jamais » = seulement à la demande).
- `run.sh` : une passe. Pendant qu'elle tourne, il vérifie toutes les 10 s si « Annuler » a été cliqué dans l'app, et arrête alors Claude.
- `CLAUDE.md` : les consignes de l'agent.

Prérequis : `claude`, `jq`, `curl`, `flock`, et le dépôt accessible en `/opt/worktracking`.

Installation (en root) :

```sh
cp /opt/worktracking/agent/systemd/* /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now stage-hunt-poll.timer
```

Test d'une passe : `sudo -u claude /opt/worktracking/agent/run.sh`. Journal : `journalctl -u stage-hunt-poll`.

Si `API_PORT` change, ajouter `Environment=WT_URL=http://127.0.0.1:<port>` à `stage-hunt-poll.service`.

## Développement

```sh
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt
DATA_DIR=./data .venv/bin/uvicorn main:app --reload --port 8000
.venv/bin/python -m unittest

cd frontend && npm install && npm run dev
```

Le front de dev est sur `http://localhost:3000` et passe `/api` au backend du port 8000.
