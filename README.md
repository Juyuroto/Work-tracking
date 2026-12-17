<p align="center">
  <img src="frontend/public/favicon.svg" width="96" alt="Logo de Work-tracking">
</p>

<h1 align="center">Work-tracking</h1>

<p align="center">
  <b>Ta recherche de stage ou d'alternance, en pilote automatique.</b><br>
  Claude trouve les offres, adapte ta lettre et ton CV sur ton propre design,<br>
  et l'app suit chaque candidature jusqu'à la réponse.
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/offres-sombre.png">
    <img src="docs/images/offres.png" width="900" alt="Page Offres : la recherche à gauche, les offres trouvées au centre, le détail d'une offre à droite">
  </picture>
</p>

## En bref

- **Veille automatique** : Claude parcourt les sites d'emploi de ton choix toutes les quelques heures et dépose les nouvelles offres dans l'app.
- **Offres notées** : chaque offre reçoit une note de 1 à 5 selon ton CV, avec ce qui colle et ce qui bloque. Les doublons sont regroupés et les offres expirées signalées. Tu peux aussi coller le lien d'une annonce.
- **Candidatures spontanées** : l'app trouve des entreprises dans l'annuaire public, par secteur, lieu et taille, et Claude cherche leur site et leur adresse de contact.
- **Lettre et CV sur mesure** : pour chaque offre, Claude réécrit ta lettre et ton CV directement sur tes PDF d'origine. Ton design est conservé.
- **Envoi en un clic** : un mail prêt à partir depuis ton adresse, avec la lettre et le CV adaptés en pièces jointes.
- **Contrôle avant envoi** : repères oubliés, mauvais nom d'entreprise, fautes : tout est relu avant de partir.
- **Suivi des réponses** : l'app lit ta boîte Gmail en lecture seule, repère les réponses et te propose les relances.
- **Entretiens** : date, lien, export vers ton agenda et fiche de préparation écrite par Claude.
- **Réseau** : tes contacts reliés aux offres de leur entreprise, des rappels, des messages prêts à copier, et les forums et job datings à venir.
- **Tableau de bord** : objectif de la semaine, taux de réponse, et ce qui marche le mieux.
- **Après un oui** : les démarches à cocher (convention ou contrat) et le minimum légal de rémunération.
- **Tout se règle dans l'app** : sources, sites exclus, relances, modèles de mail, modèle de Claude.

## Exemple : la semaine de Léa

> Léa est en 3ᵉ année de BUT Réseaux et Télécoms. Elle cherche une alternance en cybersécurité, à Bordeaux ou à Toulouse.
>
> *Les captures utilisent des données de démonstration : Léa et les entreprises sont fictives.*

### 1. Elle décrit sa recherche, une seule fois

« Cybersécurité, Réseaux et télécoms · alternance · Bordeaux, Toulouse, télétravail ». Toutes les 8 h, Claude cherche sur France Travail, HelloWork, Welcome to the Jungle et les autres sources, puis range les offres dans l'app. Ce matin, il en a trouvé 14 (capture ci-dessus).

### 2. Elle choisit une offre : Claude adapte sa lettre et son CV

Elle clique sur « Préparer ma candidature » pour *Analyste SOC junior chez Nordlys Sécurité*. Sa lettre avait été écrite pour une autre entreprise : Claude la réécrit pour cette offre, et Léa voit chaque mot changer en direct.

<p align="center">
  <img src="docs/images/candidature.png" width="900" alt="Claude réécrit la lettre : mots ajoutés en vert, mots retirés en rouge, et le panneau d'envoi à droite">
</p>

Le résultat garde **son propre design** : Claude réécrit le texte directement sur ses PDF d'origine.

<p align="center">
  <img src="docs/images/avant-apres.png" width="900" alt="Avant et après : la lettre et le CV d'origine, puis leurs versions adaptées par Claude, avec la même mise en page">
</p>

### 3. Elle envoie depuis l'app

Le mail est déjà rempli à partir de ses modèles : objet, message, et l'adresse trouvée dans l'offre. La lettre et le CV adaptés sont joints. Elle relit, puis clique sur « Envoyer ».

### 4. Elle suit tout au même endroit

L'app lit sa boîte Gmail et classe chaque candidature :
- Brèche Conseil a répondu : on lui propose un entretien ;
- Hélio Data n'a pas répondu après 7 jours : un bouton « Relancer » prépare le mail de relance.

<p align="center">
  <img src="docs/images/suivi.png" width="900" alt="Page Suivi : les candidatures rangées en brouillons, envoyées, à relancer, réponses, entretiens et terminées">
</p>

### 5. Elle règle l'app à sa façon

Elle peut :
- ajouter un site d'emploi ou en exclure un ;
- changer le délai avant une relance ;
- modifier ses modèles de mail ;
- choisir entre Sonnet (rapide) et Opus (plus soigné) pour les lettres.

<p align="center">
  <img src="docs/images/parametres.png" width="900" alt="Page Paramètres : les sources de recherche avec un interrupteur chacune, l'ajout d'une source et les sites exclus">
</p>

### Et sur téléphone

<p align="center">
  <img src="docs/images/mobile.png" width="760" alt="Les pages Offres, Candidature et Suivi sur mobile">
</p>

## Comment ça marche

```mermaid
flowchart LR
  T([Toi]) --> W[App web<br/>React + Vite]
  W <--> A[API<br/>FastAPI + fichiers JSON]
  V[Agent de veille<br/>Claude Code] -- offres --> A
  L[Agent lettres<br/>Claude Code] -- lettre et CV --> A
  V -. recherche web .-> S[(Sites d'emploi)]
  A -- envoi SMTP --> M[(Ta boîte mail)]
  A -. lecture IMAP .-> M
```

- L'app et tes données (des fichiers JSON) restent chez toi, sur ta machine ou ton serveur. Seuls l'offre et tes documents partent à Claude pour la rédaction.
- L'agent de veille n'a accès qu'à la recherche web. Il ne postule jamais et ne crée aucun compte.
- L'agent des lettres n'a aucun outil : il reçoit l'offre et tes documents, et renvoie le texte.

## Installer

```sh
git clone https://github.com/Juyuroto/Work-tracking.git
cd Work-tracking
docker compose up -d --build
```

L'app s'ouvre sur `http://localhost:3000`. Elle n'a pas de connexion : garde-la sur ta machine ou derrière ton VPN.

La veille et les lettres demandent en plus les agents Claude, qui s'installent à part.

Pour la suite, voir [docs/installation.md](docs/installation.md) :
- les agents Claude ;
- l'envoi des mails ;
- la lecture de Gmail ;
- les sauvegardes ;
- le développement.

**Stack** : React 19 + Vite, FastAPI (Python), Docker Compose, Claude Code.
