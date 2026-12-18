# Installation et configuration

## Lancer l'app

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
| `SMTP_HOST` | | serveur SMTP pour « Envoyer » (ex. `smtp.gmail.com`) ; sans `SMTP_HOST`, `SMTP_USER` et `SMTP_PASSWORD`, l'envoi est désactivé |
| `SMTP_PORT` | `587` | `587` (STARTTLS) ou `465` (TLS direct) |
| `SMTP_USER` | | identifiant SMTP, en général l'adresse mail |
| `SMTP_PASSWORD` | | mot de passe SMTP ; pour Gmail, un mot de passe d'application (validation en deux étapes requise) |
| `MAIL_FROM` | `SMTP_USER` | adresse d'expédition, si elle diffère de l'identifiant |

Avec Gmail (`SMTP_HOST=smtp.gmail.com`), le backend lit aussi la boîte en IMAP (`imap.gmail.com`, lecture seule, même mot de passe d'application) toutes les 10 minutes par défaut. Il ne regarde que les réponses aux candidatures envoyées par l'app : même fil (Message-ID) ou même adresse que le destinataire. Une relance est proposée 7 jours après un envoi sans réponse, avec 2 relances maximum. Ces réglages, les sources de la veille, les sites exclus et les modèles de mail se modifient dans la page Paramètres (`parametres.json`).

Mise à jour : `git pull && docker compose up -d --build`, puis `systemctl restart stage-hunt-lettre stage-hunt-taches stage-hunt-formulaire stage-hunt-bot` pour les services installés.

## Données

Elles sont dans le volume Docker `worktracking_data` (`offres.json`, `contacts.json`, `recherche.json`, `profil.json` pour le modèle de lettre et le texte du CV, `lettres.json` pour les lettres adaptées, `candidatures.json` pour les brouillons, les envois et les réponses reçues, `formulaires.json` et `formulaire-*.png` pour les formulaires des sites carrières et leurs captures, `taches.json` pour les petites tâches de Claude, `controles.json` pour les contrôles avant envoi, `entreprises.json` et `evenements.json` pour les entreprises et les forums trouvés, `cv.pdf` et `lettre.pdf` pour les documents d'origine).

Sauvegarde :

```sh
docker run --rm -v worktracking_data:/data -v "$PWD":/backup alpine tar czf /backup/worktracking-data.tgz -C /data .
```

## Agent de veille

L'agent (`agent/`) tourne sur la même machine que l'app, avec Claude Code connecté sous l'utilisateur `claude`. Il lit la recherche (domaine, type, lieux, mots-clés) saisie dans l'app, cherche les offres sur le web avec WebSearch et WebFetch seulement, puis les envoie à l'API (`/api/agent/passe`). Les doublons sont ignorés, et une offre déjà connue sous un autre lien est regroupée avec la première.

- `poll.sh` : lancé toutes les 2 min par `stage-hunt-poll.timer`. Il lance une passe si « Lancer une recherche » a été cliqué, ou si la dernière passe date de plus que la fréquence choisie dans « Ma recherche » (8 h par défaut, « Jamais » = seulement à la demande).
- `run.sh` : une passe. Pendant qu'elle tourne, il vérifie toutes les 10 s si « Annuler » a été cliqué dans l'app, et arrête alors Claude.
- `CLAUDE.md` : les consignes de l'agent.
- `lettre.sh` : tourne en continu via `stage-hunt-lettre.service`. Toutes les 3 s, il regarde si une lettre est demandée dans l'app, lance Claude sans aucun outil avec les consignes de `lettre.md` et renvoie le texte à l'API au fil de l'écriture (`/api/agent/lettre/...`). Une nouvelle demande pour la même offre arrête la rédaction en cours. Le modèle (Sonnet ou Opus) se choisit dans Paramètres ; `LETTRE_MODELE` du service sert de repli.
- `taches.sh` : tourne en continu via `stage-hunt-taches.service`. Toutes les 3 s, il prend la prochaine petite tâche de l'app, lance Claude avec la consigne `taches/<type>.md` et le format de réponse `taches/<type>.json`, puis renvoie le résultat à l'API (`/api/agent/tache/...`). Types : `note`, `controle`, `mail` et `message` (aucun outil), `annonce` et `verification` (WebFetch), `entreprises`, `entretien` et `evenements` (WebSearch et WebFetch). `TACHE_DELAI_MAX` (600 s par défaut) limite la durée d'une tâche.

Trois tâches partent toutes seules et se coupent dans Paramètres → Claude : noter les nouvelles offres, vérifier si elles sont encore ouvertes (tous les 3 jours), écrire le mail quand une lettre est prête. Elles consomment l'abonnement Claude du serveur comme les lettres.

Prérequis : `claude`, `jq`, `curl`, `flock`, `timeout`, `mkfifo`, et le dépôt accessible en `/opt/worktracking`.

Installation (en root) :

```sh
cp /opt/worktracking/agent/systemd/* /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now stage-hunt-poll.timer stage-hunt-lettre.service stage-hunt-taches.service
```

Test d'une passe : `sudo -u claude /opt/worktracking/agent/run.sh`. Journal : `journalctl -u stage-hunt-poll` (veille), `journalctl -u stage-hunt-lettre` (lettres) et `journalctl -u stage-hunt-taches` (petites tâches).

Si `API_PORT` change, ajouter `Environment=WT_URL=http://127.0.0.1:<port>` à `stage-hunt-poll.service`, `stage-hunt-lettre.service`, `stage-hunt-taches.service`, `stage-hunt-formulaire.service` et `stage-hunt-bot.service`.

## Entreprises

La page Entreprises interroge l'annuaire public `recherche-entreprises.api.gouv.fr` (gratuit, sans clé) depuis le backend : le serveur doit pouvoir le joindre en HTTPS. L'annuaire ne donne ni site ni adresse mail : c'est Claude qui les cherche, pour les entreprises choisies.

## Formulaires des sites carrières

Quand une offre d'un site listé dans Paramètres → Sites carrières est enregistrée, `stage-hunt-formulaire.service` (`agent/formulaire/formulaire.py`) ouvre le formulaire dans un Chromium headless (Playwright), demande les réponses à Claude sans aucun outil, remplit et prend une capture, sans rien envoyer : pendant la préparation, le navigateur ne fait aucune requête d'envoi avant le premier remplissage, sauf la connexion au site. Le formulaire ne part qu'après « Valider et envoyer » dans la page Candidature. Un CAPTCHA, une connexion SSO ou une double authentification arrêtent l'agent : la candidature est alors à finir à la main.

Portails en plusieurs étapes (SAP SuccessFactors, Workday, Taleo…) : l'agent remplit chaque étape, la capture, clique « Suivant » (8 étapes au plus) et s'arrête devant le bouton d'envoi final, qu'il ne clique jamais pendant la préparation. **Tes réponses, CV et lettre compris, sont enregistrés en brouillon sur le portail** pendant la préparation : après le premier remplissage, le navigateur ne peut envoyer de données qu'à l'hôte exact du portail, et rien aux autres hôtes (traqueurs, CDN). La candidature finale ne part qu'après « Valider et envoyer » : l'agent refait alors le parcours étape par étape avec tes valeurs validées. Si une étape contient un champ requis inconnu, la préparation s'arrête en « à valider » : réponds aux champs ⚠ puis relance. Si un « Suivant » mène à une page de confirmation, le statut passe à « à vérifier » : le portail a peut-être déjà enregistré la candidature.

Le portail est souvent sur un autre domaine que le site carrières. Exemple OVHcloud : l'offre est sur `careers.ovhcloud.com`, « Postuler » mène à `career5.successfactors.eu`. Déclare deux sites carrières : `careers.ovhcloud.com` (sans compte) et `career5.successfactors.eu` (« demande un compte »), puis mets l'entrée `career5.successfactors.eu` dans `comptes.json`. Les identifiants ne servent que sur les domaines déclarés « demande un compte » (ou leurs sous-domaines, en https) et seulement sur un vrai formulaire de connexion.

Le brouillon n'est enregistré que sur un portail déclaré (l'hôte du site de l'offre, ceux de « demande un compte » et ceux des sites carrières actifs) ou sur un portail multi-étapes connu atteint par « Postuler » depuis la page de l'offre (liste en dur `LOGICIELS` dans `formulaire.py`, hôtes précis : `*.myworkdayjobs.com`, `wd*.myworkdaysite.com`, `career*.successfactors.eu` et `.com`, `*.taleo.net`, `careers-*.icims.com`, `*.csod.com`, `jobs.jobvite.com`, `jobs.smartrecruiters.com`). Un site déclaré avec un chemin (`jobs.lever.co/acme`) ne vaut que sous ce chemin. Lever, Greenhouse, Workable, Teamtailor, etc. restent possibles en une seule page, sans brouillon. Sur un autre hôte, l'agent remplit une seule page, ne clique rien et la candidature est « à finir ». Après le premier remplissage, le navigateur n'envoie rien aux hôtes tiers (images, requêtes XHR et ping bloquées ; seuls scripts, feuilles de style et polices passent, sans valeur saisie dans l'URL). Avant le premier remplissage, les envois du navigateur sont bloqués, sauf, après une connexion réussie, les appels XHR et fetch vers l'hôte exact de cette connexion (sans identifiant dans la requête ni redirection ailleurs) : SuccessFactors charge ses pages ainsi. Les cases de consentement ne sont jamais cochées avant ta confirmation : réponds aux champs ⚠ et relance, l'agent reprend alors tes réponses. Si le portail reprend un brouillon et ouvre une étape plus loin que la première, l'envoi s'arrête : à finir à la main.

Risques résiduels : un vrai bouton d'envoi final libellé « Continuer » ou « Suivant » est indétectable ; l'agent s'arrête avant tout « Suivant » si l'étape a une case de consentement non confirmée ou un texte de récapitulatif, mais pas au-delà. Sur les portails multi-clients (SuccessFactors), un identifiant n'est valable que pour le portail de l'entreprise où le compte a été créé : un compte par entreprise. Quand un bouton du site carrières d'une entreprise, déclaré avec compte, mène à son portail SuccessFactors partagé (career*.successfactors.eu ou .com), l'agent y utilise le compte de ce site, seulement si l'adresse du portail garde le même client (`company=`) que celle atteinte par le clic.

Offres des sites de recherche (JobTeaser, HelloWork, Indeed, LinkedIn, Welcome to the Jungle…) : quand l'offre n'est pas sur un site carrières déclaré, l'agent ouvre la page de l'offre, clique « Postuler » / « Candidater » / « Apply » (nouvel onglet ou fenêtre surgissante suivis, 4 sauts au plus) et remplit le formulaire atteint, avec les mêmes protections. Brouillon permis seulement si l'hôte final est déclaré ou dans la liste des logiciels de recrutement ; sinon, un formulaire d'une seule page est rempli sans rien envoyer, et un formulaire en plusieurs étapes est « à finir ». En « envoyer », l'agent refait le même chemin et vérifie que l'URL du formulaire (hôte, chemin et identifiant d'offre en paramètre) est celle de la préparation, sinon « à finir ».

Candidater sur la plateforme elle-même (LinkedIn Easy Apply, Indeed, Welcome to the Jungle, JobTeaser, y compris dans une fenêtre modale de la même page) : dans Paramètres → Sites carrières, ajoute la plateforme (par exemple `www.linkedin.com`) avec « Demande un compte » et saisis tes identifiants. Les offres de ce site s'y rattachent : l'agent se connecte, clique « Postuler », remplit la modale et prépare. Si la connexion passe par l'école (SSO, CAS) sur un autre domaine, déclare aussi ce domaine avec « Demande un compte » : pendant la connexion, l'agent n'accepte alors les redirections et les POST de formulaire (ticket CAS, assertion SAML) que vers les hôtes déclarés avec compte, en https et sans identifiant dans la requête, et ne saisit les identifiants que sur le domaine de la page de connexion ; sinon la candidature est « à finir » (« Connecte-toi sur <hôte> : ajoute-le dans Sites carrières avec « Demande un compte » »). Double authentification, code par mail ou SMS, CAPTCHA et page anti-robot : « à finir à la main », sans contournement. Une page d'inscription ou de création de compte est toujours « à finir » : fais la première candidature à la main, puis déclare l'hôte avec « Demande un compte ».

Le compte candidat se crée toi-même : l'agent ne crée jamais de compte. Si le portail crée le compte à la première candidature (formulaire avec « Choisir un mot de passe »), ou ne propose qu'un lien « Créer un compte », la candidature est « à finir » : crée ton compte sur le portail (en postulant une première fois à la main si besoin), puis ajoute tes identifiants sur le serveur. L'agent ne contourne pas les CAPTCHA ni les blocages anti-robot : la candidature est à finir à la main, avec les réponses préparées.

L'agent ne prépare jamais de candidature sur un job board : ceux de sa liste intégrée (HelloWork, Wizbii, Welcome to the Jungle, JobTeaser, Indeed, APEC, France Travail…), les sources de recherche et les sites exclus des Paramètres. Pour une offre trouvée sur un job board, il cherche directement la même offre sur le site de l'entreprise, et il s'arrête si un bouton « Postuler » mène à un job board. Pour une candidature spontanée sans adresse mail, il cherche de la même façon la page du site carrières qui porte le bouton « Candidature spontanée » (ou la page de candidature spontanée elle-même) et clique dessus ; un bouton qui ouvre un mail donne l'adresse à saisir dans l'app. Si ce bouton mène à ton profil candidat (SuccessFactors chez OVHcloud), l'agent déplie ses sections (« Développer toutes les sections »), garde les valeurs déjà saisies quand Claude n'en propose pas, ignore les boutons de suppression, d'annulation ou de déconnexion, et prend « Enregistrer » comme bouton d'envoi, cliqué seulement après ta validation. Une liste déroulante qui n'est pas une vraie liste HTML (menu SAP de SuccessFactors, liste à saisie semi-automatique) est ouverte pour lire ses options : Claude en choisit une, l'agent clique dessus et vérifie ce qui s'affiche ; une réponse hors des options est « à compléter », avec la liste des options. À l'envoi, l'agent repart de la page de départ de la préparation et refait les mêmes clics. Quand la page de l'offre bloque les robots, l'agent demande aussi à Claude (WebSearch et WebFetch, `agent/origine.md`) la même offre sur le site de l'entreprise, puis prépare le formulaire là-bas. L'adresse trouvée n'est gardée que si son hôte est un site carrières déclaré, un logiciel de recrutement connu ou un hôte dont un nom commence par celui de l'entreprise (ou une page Lever, Greenhouse, Workable ou Ashby au nom exact de l'entreprise, comme `jobs.lever.co/scaleway/…`), et la préparation dit sur quel site elle a été faite, à vérifier avant d'envoyer. Sinon, ou si ce site bloque aussi, la candidature est « à finir » avec le lien. Un CAPTCHA invisible (reCAPTCHA v3, hCaptcha invisible) n'arrête pas la préparation : seule une vérification affichée à l'écran l'arrête.

Installation (utilisateur `claude`, puis root) :

```sh
cd /opt/worktracking/agent/formulaire
sudo -u claude python3 -m venv .venv
sudo -u claude .venv/bin/pip install -r requirements.txt
sudo -u claude .venv/bin/playwright install chromium
.venv/bin/playwright install-deps chromium
cp /opt/worktracking/agent/systemd/stage-hunt-formulaire.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now stage-hunt-formulaire
```

Le service installe lui-même Chromium à chaque démarrage s'il manque ou si la version de Playwright a changé (sauf si `CHROMIUM_CHEMIN` est défini). Si l'app affiche « Executable doesn't exist », il suffit donc de `systemctl restart stage-hunt-formulaire` ; la première fois, le téléchargement prend une à deux minutes. `install-deps` reste à lancer une fois en root.

Chromium tourne dans son bac à sable, qui demande les user namespaces non privilégiés (actifs par défaut sur Debian ; sur Ubuntu 23.10 et plus, il faut un profil AppArmor pour Chromium). Si le statut indique « Chromium ne peut pas démarrer son bac à sable », c'est ce point qui manque.

Sites avec compte : les identifiants se saisissent dans Paramètres → Sites carrières ; l'agent les demande à l'app au moment de la connexion, avec le jeton de la demande, et ne les garde pas ensuite. Le fichier `comptes.json` du serveur reste possible en secours (mode 600, propriétaire du service). Un mot de passe différent par site, et pour les plateformes partagées (Workday, Teamtailor…), déclarer le sous-domaine de l'entreprise (`acme.wd3.myworkdayjobs.com`) plutôt que la plateforme :

```sh
sudo -u claude install -D -m 600 /dev/null /home/claude/.config/worktracking/comptes.json
sudo -u claude nano /home/claude/.config/worktracking/comptes.json
```

```json
{ "acme.wd3.myworkdayjobs.com": { "identifiant": "moi@exemple.fr", "mot_de_passe": "…" } }
```

Journal : `journalctl -u stage-hunt-formulaire`.

## Bot Discord

`stage-hunt-bot.service` (`agent/bot/`) t'écrit en message privé pour chaque nouvelle offre trouvée par la veille, la mieux notée d'abord, avec « Intéressé » et « Pas pour moi ». Après « Intéressé », il fait écrire la lettre (et préparer le formulaire si l'offre est sur un site carrière), puis t'envoie l'aperçu du mail ou du formulaire avec un bouton « Envoyer » : rien ne part sans ce clic. Tu peux aussi lui écrire librement (« trouve-moi des stages SOC à Lyon », « raccourcis le 2e paragraphe ») ; Claude répond sans aucun outil, et une nouvelle recherche demande ta confirmation. Tu peux aussi lui coller le lien d'une offre ou lui écrire « postule chez Acme » : un appel Claude séparé (WebSearch et WebFetch, `agent/bot-offre.md`) lit l'offre ou trouve le site officiel et l'adresse de recrutement de l'entreprise, puis le bot l'ajoute à l'app et prépare la candidature comme après « Intéressé ». Seul un lien écrit dans tes messages est accepté.

Côté Discord (portail développeur) :

1. Crée une application, puis dans Bot : « Reset Token » pour obtenir le token, laisse les trois « Privileged Gateway Intents » désactivés et désactive « Public Bot ».
2. Crée un serveur privé où tu es seul, puis invite le bot (OAuth2 → URL Generator, scope `bot`, aucune permission).
3. Dans Discord, Paramètres → Avancés → Mode développeur, puis clic droit sur ton pseudo → « Copier l'identifiant de l'utilisateur ».

Sur le serveur :

```sh
cd /opt/worktracking/agent/bot
sudo -u claude python3 -m venv .venv
sudo -u claude .venv/bin/pip install -r requirements.txt
sudo -u claude install -D -m 600 /dev/null /home/claude/.config/worktracking/bot.conf
sudo -u claude nano /home/claude/.config/worktracking/bot.conf
```

```
DISCORD_TOKEN=le_token_du_bot
DISCORD_USER_ID=ton_identifiant
APP_URL=https://adresse-de-ton-app
```

`APP_URL` est facultatif (bouton « Voir dans l'app »). Puis en root :

```sh
cp /opt/worktracking/agent/systemd/stage-hunt-bot.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now stage-hunt-bot
```

Le bot ne répond qu'à ton compte, en message privé. Au premier démarrage, il considère toutes les offres existantes comme déjà vues. Journal : `journalctl -u stage-hunt-bot`.

## Développement

```sh
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt
DATA_DIR=./data .venv/bin/uvicorn main:app --reload --port 8000

cd frontend && npm install && npm run dev
npm test
```

Le front de dev est sur `http://localhost:3000` et passe `/api` au backend du port 8000.
