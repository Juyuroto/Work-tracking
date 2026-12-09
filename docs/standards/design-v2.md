# Charte visuelle et UX — Work-tracking v2

## 1. Direction

1. Cockpit sombre « tableau de bord » : une seule couleur d'accent (indigo existant `#8585f6`), le sens porté par des pastilles icône + couleur de statut sur des cartes surélevées.
2. Chaque bloc a UN chiffre clé ou UNE action principale ; les listes de texte deviennent des cartes à avatar, icône et jauge ; peu de mots, beaucoup d'air.
3. Mobile d'abord (360 / 768 / 1280) : barre d'onglets en bas sur mobile, barre latérale à icônes sur ordinateur ; aucune information par la couleur seule.

Hypothèses (sans changement de fonctionnalité) : on garde les tokens existants (`--color-*`, `--tone-*`, `--space-*`, `--radius-*`) et on en ajoute. Icônes : `lucide-react` (validé, voir § 7), noms lucide ci-dessous ; repli = SVG en ligne 24×24, trait 2, `stroke="currentColor"`, `fill="none"`, `stroke-linecap/linejoin="round"`. Police : `system-ui` inchangée (aucune police externe). Pas de bitmap.

---

## 2. Tokens

### 2.1 Palette (tous calculés, WCAG, script `python3 -I`)

Fonds par niveau (profondeur = clarté croissante) :

| Token | Hex | Usage |
|---|---|---|
| `--color-bg-nav` (nouveau) | `#101010` | barre latérale, barre du bas |
| `--color-bg` | `#161616` | fond de page (inchangé) |
| `--color-surface-sunken` | `#1e1e1e` | colonnes kanban, pistes de jauge, squelette fond |
| `--color-surface` | `#242424` | cartes (inchangé) |
| `--color-surface-raised` (nouveau) | `#2e2e2e` | carte survolée, menu, popover |
| `--color-field-bg` | `#2a2a2a` | champs (inchangé) |

Texte et bordures :

| Token | Hex | Usage |
|---|---|---|
| `--color-title` | `#ffffff` | titres, chiffres clés |
| `--color-text` | `#cecece` | texte courant |
| `--color-text-muted` | `#a0a0a0` | méta, légendes, icônes inactives |
| `--color-border` | `#353535` | séparateurs et cadres de carte (décoratif, pas porteur de sens) |
| `--color-border-strong` | `#929292` | contour des champs/composants interactifs |

Accent, sémantique :

| Token | Hex | Usage |
|---|---|---|
| `--color-accent` | `#8585f6` | actions principales, onglet actif, anneau/liens |
| `--color-accent-hover` | `#b1b1f9` | survol |
| `--color-accent-active` | `#a3a3f8` | pressé |
| `--color-accent-soft` (nouveau) | `#2a2a52` | fond de pastille d'accent, onglet actif |
| `--color-on-accent` | `#161616` | texte sur accent |
| `--color-focus` | `#4d9bff` | anneau de focus 2px, offset 2px |
| `--color-success` | `#6fdc96` / bg `#1f3d29` | succès |
| `--color-warning` | `#ffc078` / bg `#3a2a12` | avertissement |
| `--color-danger` | `#ff5655` (texte sur fond teinté : `#ffb4b3` / bg `#391c1c`) | danger |
| `--color-info` | `#6cb6ff` / bg `#303b47` | info |

(Les `--tone-*` existants restent ; `info` passe de l'indigo au bleu `#6cb6ff` pour ne pas se confondre avec l'accent.)

Contrastes :

| Couple | Ratio | Seuil |
|---|---|---|
| text `#cecece` / bg `#161616` | 11.50 | 4.5 OK |
| text / surface `#242424` | 9.86 | OK |
| title `#fff` / surface | 15.52 | OK |
| muted `#a0a0a0` / bg | 6.92 | OK |
| muted / surface | 5.94 | OK |
| muted / surface-raised `#2e2e2e` | 5.19 | OK |
| icône muted / bg-nav `#101010` | 7.28 | 3 OK |
| accent `#8585f6` / bg | 5.76 | OK |
| accent / surface | 4.94 | OK |
| on-accent `#161616` / accent | 5.76 | OK (bouton plein) |
| accent-hover `#b1b1f9` / accent-soft `#2a2a52` (texte onglet actif) | 6.78 | OK |
| accent / accent-soft (icône) | 4.31 | 3 OK (icône seule) |
| border-strong `#929292` / surface | 4.99 | 3 OK |
| focus `#4d9bff` / surface | 5.51 | 3 OK |
| danger `#ff5655` / surface | 4.96 | OK |
| border `#353535` / bg | 1.48 | décoratif uniquement, jamais seul pour délimiter un contrôle |

### 2.2 Statuts de candidature (`ApplicationStatus`)

Fond de pastille = couleur fg à 16 % sur `#242424` (valeur figée en hex). Chaque statut a aussi une icône : la couleur n'est jamais seule.

| Statut | Libellé | fg | bg | Ratio fg/bg | Icône lucide |
|---|---|---|---|---|---|
| `a_postuler` | À postuler | `#9db0cc` | `#373a3f` | 5.17 | `PenLine` |
| `envoyee` | Envoyée | `#6cb6ff` | `#303b47` | 5.30 | `Send` |
| `relancee` | Relancée | `#ffc078` | `#473d31` | 6.60 | `BellRing` |
| `entretien` | Entretien | `#5fd6d0` | `#2d4040` | 6.26 | `CalendarClock` |
| `offre` | Offre reçue | `#6fdc96` | `#304136` | 6.38 | `PartyPopper` |
| `refus` | Refus | `#ff8a89` | `#473434` | 5.11 | `CircleX` |
| `sans_reponse` | Sans réponse | `#a8a8a8` | `#393939` | 4.86 | `Hourglass` |

Tokens : `--status-<nom>-fg` / `--status-<nom>-bg` (ex. `--status-entretien-fg`).

### 2.3 Statuts d'offre (`OfferStatus`)

| Statut | Libellé | fg | bg | Ratio | Icône |
|---|---|---|---|---|---|
| `nouvelle` | Nouvelle | `#6cb6ff` | `#303b47` | 5.30 | `Sparkles` |
| `retenue` | Retenue | `#6fdc96` | `#304136` | 6.38 | `BookmarkCheck` |
| `ecartee` | Écartée | `#a8a8a8` | `#393939` | 4.86 | `EyeOff` |
| `expiree` | Expirée | `#d6a77a` | `#403932` | 5.23 | `CalendarX` |

### 2.4 Tranches de score (0-100)

Seuils alignés sur l'existant (60 / 80). Le nombre est toujours affiché au centre de la jauge.

| Tranche | Étiquette | Couleur anneau/barre | Ratio / surface | Icône d'appoint |
|---|---|---|---|---|
| 0-39 | Faible | `#ff8a89` | 6.84 | `ArrowDown` |
| 40-59 | Moyen | `#a8a8a8` | 6.53 | `Minus` |
| 60-79 | Bon | `#ffc078` | 9.66 | `ArrowUp` |
| 80-100 | Excellent | `#6fdc96` | 9.13 | `Star` |
| non noté | — | `#a0a0a0` pointillé | 5.94 | `CircleDashed` |

Piste de jauge : `--color-surface-sunken` ; le trait fait 3:1 minimum contre la piste (vérifié : toutes les couleurs ≥ 6.5 sur surface).

### 2.5 Avatar entreprise (couleur dérivée du nom)

`index = somme des codes UTF-16 du nom normalisé (trim, minuscules) modulo 8`. Initiale = première lettre alphanumérique en majuscule (`?` sinon). Cercle 40px (28px en liste dense, 56px en fiche).

| i | Fond | Texte | Ratio |
|---|---|---|---|
| 0 | `#682727` | `#f6cbcb` | 7.51 |
| 1 | `#685727` | `#f6ebcb` | 5.93 |
| 2 | `#476827` | `#e0f6cb` | 5.56 |
| 3 | `#276837` | `#cbf6d6` | 5.67 |
| 4 | `#276868` | `#cbf6f6` | 5.53 |
| 5 | `#273768` | `#cbd6f6` | 7.91 |
| 6 | `#472768` | `#e0cbf6` | 7.99 |
| 7 | `#682757` | `#f6cbeb` | 7.27 |

Tokens `--avatar-0-bg` … `--avatar-7-fg`. Texte : 1rem (0.875rem en 28px), graisse 700. Décoratif : `aria-hidden`, le nom reste en texte à côté.

### 2.6 Typographie (police système conservée)

Ratio 1.25, base 16px minimum.

| Token | Valeur | Usage |
|---|---|---|
| `--font-size-xs` | 0.75rem (12px) | étiquettes de badge, légendes d'onglet mobile (réservé à ces cas, graisse 500) |
| `--font-size-sm` | 0.875rem (14px) | méta, badges |
| `--font-size-base` | 1rem | corps, champs (évite le zoom iOS) |
| `--font-size-lg` | 1.25rem | titres de carte/section |
| `--font-size-xl` | 1.75rem | titre de page |
| `--font-size-2xl` (nouveau) | 2.25rem (36px) | chiffre clé StatTile |
| `--font-size-3xl` (nouveau) | 3rem (48px) | chiffre héros « Aujourd'hui » (desktop seulement ; 2.25rem sur mobile) |

Graisses : 400, 500, 700 (déjà en place). Interlignes : 1.5 corps, 1.25 titres, 1 pour chiffres clés (`--line-height-none: 1`). `font-variant-numeric: tabular-nums` sur tous les chiffres (compteurs, scores, dates).

### 2.7 Espacements, rayons, ombres, mouvement

- Espaces (existant + ajouts) : `--space-1` 4px, `-2` 8, `-3` 12, `-4` 16, `-5` 24, `-6` 32, `-8` 48, `--space-10` 64 (nouveau), `--space-12` 96 (nouveau).
- Rayons : `--radius-sm` 4px (badges, champs), `--radius-md` 8px (boutons, cartes de kanban), `--radius-lg` 16px (cartes, tuiles ; nouveau), `--radius-pill` 999px (pastilles, chips), cercle 50 % (avatars).
- Élévation (dark : on éclaircit le fond ET on ajoute une ombre) :
  - `--elevation-0` : aucune ombre, fond `bg`.
  - `--elevation-1` (cartes) : `0 1px 2px rgb(0 0 0 / 0.4), 0 0 0 1px #353535`, fond `surface`.
  - `--elevation-2` (survol carte, menu) : `0 4px 12px rgb(0 0 0 / 0.5), 0 0 0 1px #3f3f3f`, fond `surface-raised`.
  - `--elevation-3` (barre du bas, dialogue) : `0 -2px 12px rgb(0 0 0 / 0.5)`.
- Mouvement : `--duration-fast` 150ms (couleurs, survol), `--duration-base` 200ms (élévation, ouverture d'un panneau, apparition d'une carte : opacité 0→1 + `translateY(8px→0)`), `--duration-gauge` 600ms (remplissage de jauge, une seule fois à l'apparition), `--duration-skeleton` 1400ms (balayage). Courbe `--ease-out: cubic-bezier(0.2, 0, 0, 1)`. Sous `prefers-reduced-motion: reduce` : toutes les durées à 0ms, translations supprimées, squelette sans balayage (fond fixe `#2a2a2a`), jauge directement remplie.
- Disposition : `--sidebar-width` 15rem (240px) étendue ; `--sidebar-width-collapsed` 4.5rem (72px) ; `--bottom-nav-height` 4rem (64px) + `env(safe-area-inset-bottom)` ; `--container-max` 72rem (1152px) ; icônes `--icon-sm` 16px, `--icon-md` 20px, `--icon-lg` 24px, `--icon-xl` 32px.

---

## 3. Composants

Règle globale : cible tactile ≥ 44×44px, 8px d'écart entre cibles ; focus = anneau `--color-focus` 2px offset 2px sur tout élément interactif ; icône décorative `aria-hidden="true"`, icône seule = `aria-label`.

### 3.1 Navigation (`AppNav`)

Entrées (8 : au-delà de 7, voir note) : Aujourd'hui `LayoutDashboard`, Offres `Search`, Candidatures `Kanban` (repli `ListChecks`), Entreprises `Building2`, Contacts `Users`, Activité `Activity`, Profil `UserRound`, Réglages `Settings`. Déconnexion `LogOut` en bas de barre latérale.

- Ordinateur (≥ 1024px) : barre latérale fixe 240px, fond `bg-nav`, bordure droite 1px `border`. En tête : logo texte « Work-tracking » + icône `Target` 24px dans pastille accent-soft 40px. Lien : hauteur 44px, padding 0 12px, rayon 8px, icône 20px + libellé 14px/500, gap 12px. Groupes : principal (Aujourd'hui, Offres, Candidatures, Entreprises, Contacts), secondaire séparé par un filet (Activité, Profil, Réglages), puis Déconnexion en bas. 768–1023px : barre latérale repliée 72px, icônes seules + `title`/infobulle (jamais d'info seulement au survol : `aria-label` présent).
- Mobile (< 768px) : barre du bas fixe 64px, fond `bg-nav`, `elevation-3`. 5 entrées : Aujourd'hui, Offres, Candidatures, Entreprises, « Plus » (`Ellipsis`) qui ouvre une feuille depuis le bas (Contacts, Activité, Profil, Réglages, Déconnexion), 4 lignes de 56px. Chaque onglet : colonne icône 24px + libellé 12px/500, largeur 20 %, hauteur 64px.
- États : défaut icône+texte `text-muted` (7.28:1) ; survol (desktop) fond `surface` ; actif (`aria-current="page"`) fond `accent-soft`, icône et texte `#b1b1f9`, barre latérale de 3px `accent` à gauche (desktop) ou trait de 3px au-dessus (mobile) ; focus anneau ; pressé fond `surface-raised`.
- Note 8 > 7 entrées : acceptable car regroupées 5 + 3 en secondaire sur desktop et repliées sous « Plus » sur mobile.
- Remplace l'en-tête actuel `.app-nav` (ligne défilante). La page prend toute la largeur restante (marge gauche = largeur de barre), sans `max-width`.

### 3.2 En-tête de page (`PageHeader`)

Hauteur min 72px. Gauche : icône de la page dans pastille 40px (`accent-soft`, icône 20px accent) + titre `xl` 700 + description `sm` muted (1 ligne, tronquée). Droite : 1 action principale (bouton plein). Mobile : action principale passe en bouton plein largeur sous le titre ou en bouton rond flottant (FAB) 56px bas-droite à 16px au-dessus de la barre (uniquement pour « Nouvelle candidature »/« Nouvelle entreprise »/« Nouveau contact », icône `Plus`, `aria-label`).

### 3.3 Bouton (`Button`)

Hauteur 44px (48px sur formulaire de connexion), padding 0 20px, rayon 8px, 16px/500, icône 20px à gauche (gap 8px). Variantes :
- Primaire : fond `accent`, texte `on-accent`. Survol `accent-hover`, pressé `accent-active`.
- Secondaire : fond `surface-raised`, bordure 1px `border-strong`, texte `title`. Survol fond `#363636`.
- Fantôme : transparent, texte `accent`. Survol fond `accent-soft`.
- Danger : fond transparent, bordure et texte `danger` ; survol fond `tone-danger-bg`. Confirmation = plein `danger` + texte `on-danger`.
- Icône seule : 44×44px, rond (`radius-pill`), secondaire ou fantôme.
- Désactivé : opacité 0.6, `cursor: default`, pas d'ombre. Chargement (`pending`) : libellé masqué (largeur conservée), spinner SVG 20px (cercle 270° tournant 800ms linéaire ; sous reduced-motion : 3 points statiques `…`) + `aria-busy`.
- Un seul bouton primaire par bloc.

### 3.4 Badge de statut (`Badge`, `StatusBadge`)

Pastille hauteur 28px, padding 0 10px, rayon pill, 14px/500, icône 16px + libellé (gap 6px), couleurs fg/bg de §2.2-2.4. Variante compacte icône seule 28×28 (rond) avec `aria-label`, utilisée dans les cartes de kanban étroites. Pas d'état hover (non interactif).
Autres badges : type (`Stage`/`Alternance`) neutre `#353535`/`#e5e5e5`, icône `GraduationCap` / `Briefcase` ; télétravail `Home` (partiel : `HousePlus`, sur site : `Building`) ; « À faire » (relance due) `warning` + `AlarmClock`.

### 3.5 Carte (`.card`)

Fond `surface`, `elevation-1`, rayon 16px, padding 16px (mobile) / 20px (≥ 768px), gap interne 12px. Cliquable : toute la carte est un lien (`::after` étendu), survol `elevation-2` + fond `surface-raised` + `translateY(-2px)` 150ms ; focus-visible anneau externe ; actif `translateY(0)`. Carte désactivée/archivée : opacité 0.6. Chargement : squelette (3.14). Entête de carte : avatar ou pastille d'icône à gauche, titre `lg` 700 (2 lignes max, ellipsis), méta `sm` muted avec icônes 16px.

### 3.6 Tuile de chiffre (`StatTile`)

Lien/carte 100% largeur de colonne, min-hauteur 96px, padding 16px, rayon 16px, `elevation-1`. Disposition : pastille icône 40px (couleur du statut, fond bg du statut) en haut à gauche, chiffre `2xl` 700 `title` (tabular-nums), libellé `sm` muted dessous. Tuile « héros » (Aujourd'hui) : chiffre `3xl`, fond dégradé `linear-gradient(135deg, #2a2a52 0%, #242424 70%)`, bouton primaire intégré. Valeur 0 : chiffre `text-muted`, icône inchangée. États : survol `elevation-2` ; focus anneau ; chargement : bloc squelette 40×28px à la place du chiffre. Texte alternatif : `aria-label="<libellé> : <n>"`.

### 3.7 Jauge de score (`ScoreRing`, `ScoreBar`)

- Anneau (carte d'offre, fiche) : SVG 48×48, rayon 20, trait 5px, `stroke-linecap: round`, piste `surface-sunken`, arc de la couleur de tranche (§2.4) démarrant à 12 h (`rotate(-90)`), `stroke-dasharray = circonférence`, `stroke-dashoffset` animé en 600ms. Au centre : nombre 14px/700 `title`. `role="img"` `aria-label="Score 82 sur 100, excellent"`. Variante 72px (fiche, trait 7px, nombre 20px).
- Barre (listes denses, mobile étroit) : hauteur 8px, largeur 64px, rayon pill, + nombre 14px à droite. Non noté : anneau en pointillé (`stroke-dasharray: 3 4`) + `—` + icône `CircleDashed`.
- Pas d'interaction ; pas de hover.

### 3.8 Avatar entreprise (`CompanyAvatar`)

Cercle 40px (variantes 28/56), couleurs §2.5, initiale 16px/700. Contact : même composant, avec nom du contact. Si la carte est cliquable, l'avatar ne l'est pas.

### 3.9 Kanban

- Desktop (≥ 1024px) : 7 colonnes, largeur 17rem (272px), gap 16px, défilement horizontal avec `scroll-snap-type: x proximity`. Mobile : une colonne visible à la fois, onglets horizontaux défilants des statuts en tête (chaque onglet : icône 16px + compteur, hauteur 44px), la colonne choisie occupe la largeur ; déjà existant : le filtre « Afficher » est conservé sous forme de ces onglets.
- Colonne : fond `surface-sunken`, rayon 16px, padding 12px, bordure supérieure 3px couleur fg du statut. En-tête colonne : icône du statut 20px (couleur fg) + libellé 16px/700 + compteur en pastille 24px (`surface-raised`, 14px). Colonne vide : état vide compact (icône 24px muted + « Aucune »).
- Carte de candidature : fond `surface`, `elevation-1`, rayon 8px, padding 12px, gap 8px : ligne 1 avatar 28px + entreprise (14px muted, 1 ligne) ; ligne 2 titre 16px/500 (2 lignes max) ; ligne 3 méta : `CalendarClock` + date d'action (14px) et badge « À faire » si due (`AlarmClock`, warning) ; pied : `select` « Déplacer vers » + bouton 44×44 icône `MoveRight` (fonctionnalité existante, pas de glisser-déposer). Bord gauche 3px couleur fg du statut. États : survol `surface-raised`, déplacement en cours : opacité 0.6 + spinner ; focus anneau sur la carte rendue après déplacement.

### 3.10 Formulaire (`Field`, `TextField`, `SelectField`, `Checkbox`, `ListEditor`)

- Champ : hauteur 48px, padding 0 12px, rayon 8px, fond `field-bg`, bordure 1px `border-strong`, texte 16px `title`. Label 14px/500 `text` au-dessus (visible), aide 14px muted dessous. Icône optionnelle à gauche 20px muted (`Search`, `Mail`, `Lock`, `Link`, `MapPin`).
- États : survol bordure `#b0b0b0` ; focus bordure `accent` 2px + anneau ; désactivé opacité 0.6 ; erreur bordure `danger` 2px + icône `CircleAlert` 16px et message 14px `#ffb4b3` sous le champ (lié par `aria-describedby`) ; chargement : spinner 20px à droite.
- Zone de texte : min-hauteur 120px. Case à cocher/radio : boîte 24px dans zone tactile 44px, coche `Check`. Groupes en sections `Section` : titre `lg` avec icône de section 20px.
- Barre d'actions de formulaire : collée en bas sur mobile (sticky, fond `bg-nav`, padding 12px 16px, `elevation-3`), bouton primaire à droite/pleine largeur, secondaire à gauche. Pas d'astérisque sans légende : champs requis marqués « Requis » 12px muted.

### 3.11 Notice (`Notice`)

Rayon 12px, padding 12px 16px, bordure 1px de la couleur fg à 50 %, fond `tone-*-bg`, icône 20px à gauche (`Info`, `CircleCheck`, `TriangleAlert`, `CircleAlert`), texte 16px `tone-*-fg` ; bouton fermer 44×44 `X` pour succès/info ; action de nouvel essai `RotateCw` pour erreur. `role="alert"` pour danger, `role="status"` sinon. Apparition 200ms.

### 3.12 État vide (`EmptyState`)

Centré, padding 48px 16px, max 320px. Pastille 72px ronde `surface-raised` contenant l'icône 32px muted (couleur du domaine), titre `lg` 700 (1 ligne), phrase `sm` muted (1 ligne), 1 bouton primaire. Petite illustration SVG autorisée : pastille + 2 cercles décoratifs `accent-soft` (24 et 12px) décalés en haut à droite. Icônes par page : voir §5.

### 3.13 Liste d'entités (`EntityList`)

Cartes (§3.5) en grille : 1 colonne (< 768), 2 (≥ 768), 3 (≥ 1280) ; gap 16px. Chaque carte : avatar, titre, 2 méta avec icônes, chevron `ChevronRight` 20px à droite (indice de navigation).

### 3.14 Squelette de chargement (`Skeleton`)

Blocs fond `#2a2a2a` rayon 8px aux dimensions finales de la carte (pas de saut de mise en page) ; balayage `linear-gradient(90deg, #2a2a2a, #333333, #2a2a2a)` 1400ms en boucle ; 3 cartes squelettes par liste ; `aria-busy="true"` sur la région + texte `sr-only` « Chargement ». Reduced-motion : fond fixe.

### 3.15 Autres

- Chip de technologie : hauteur 28px, padding 0 10px, rayon pill, fond `surface-sunken`, bordure 1px `border`, 14px `text`.
- Séparateur de section (`Section`) : titre `lg` 700 + icône 20px accent + action à droite (lien `ChevronRight`), marge basse 12px.
- Charger plus : bouton secondaire pleine largeur mobile avec `ChevronDown`.
- Confirmation de suppression en ligne : bandeau `tone-danger-bg`, icône `Trash2`, boutons Annuler (secondaire) / Supprimer (danger plein).

---

## 4. Mise en page par page

Conteneur : `.page` avec marge gauche = barre (desktop), padding 16px (360), 24px (768), 32px (1280), **pleine largeur : aucun `max-width` ni centrage** (demande d'Alain) ; grilles en `repeat(auto-fill, minmax(<min>, 1fr))` qui ajoutent des colonnes sur grand écran ; seuls les longs paragraphes et les champs d'un formulaire seul restent limités à ~70ch dans leur bloc pleine largeur ; gap vertical 24px (32px desktop). Mobile : padding-bas = 64px (barre) + 16px.

### 4.1 Connexion

Mis en avant : logo + 1 formulaire. Carte centrée 24rem, `elevation-2`, rayon 16px, padding 24px, fond de page avec halo `radial-gradient(circle at 50% 0%, #2a2a52 0%, #161616 60%)`.

```
Desktop/Mobile (identique, carte centrée)
+------------------------------+
|        (◎ Target)            |
|     Work-tracking            |
|  Suivi de recherche          |
| [✉ Email                   ] |
| [🔒 Mot de passe        👁 ] |
| [      Se connecter       ]  |
+------------------------------+
```
Erreur : Notice danger au-dessus du bouton. Œil `Eye`/`EyeOff` (44px) pour afficher le mot de passe.

### 4.2 Aujourd'hui

Mis en avant : le nombre d'offres à examiner (tuile héros) et ce qu'il faut faire maintenant. Ordre : tuile héros > 3 tuiles (relances, à postuler, entretiens) > offres nouvelles (cartes compactes) > dernier passage de l'agent.

```
Desktop 1280 (sidebar 240)
+------+--------------------------------------------------+
| nav  | ☀ Aujourd'hui            mardi 9 décembre        |
|      | +----------------------+ +------+ +------+ +----+ |
|      | | ✦ 5                  | | 🔔 2 | | ✎ 3  | | 📅1 | |
|      | | offres à examiner    | |relan.| |à post| |entr| |
|      | | [Voir les offres]    | +------+ +------+ +----+ |
|      | +----------------------+                          |
|      | Offres à examiner                    Tout voir >  |
|      | [Avatar Titre ........ (82) Retenir Écarter]      |
|      | [Avatar Titre ........ (71) Retenir Écarter]      |
|      | Dernier passage : ✔ Matin · il y a 2 h  Détails > |
+------+--------------------------------------------------+

Mobile 360
+------------------------+
| ☀ Aujourd'hui          |
| +--------------------+ |
| | ✦ 5 offres         | |
| | [Voir les offres]  | |
| +--------------------+ |
| [🔔 2 ] [✎ 3 ] [📅 1 ] |   (3 tuiles en ligne, chiffre + icône)
| Offres à examiner      |
| (Avatar) Titre   (82)  |
|  [Retenir] [Écarter]   |
| ✔ Dernier passage      |
+------------------------+
| nav du bas             |
```
Rien à faire : EmptyState `CircleCheckBig` « Tout est à jour » + lien Offres. Compteurs par statut (StatusCounts) : tuiles compactes réutilisant les couleurs de §2.2, 2 colonnes mobile / 4 desktop.

### 4.3 Offres

Mis en avant : le score (anneau) et les 2 actions Retenir / Écarter. Filtres repliés par défaut sur mobile (bouton `SlidersHorizontal` + puces des filtres actifs).

```
Desktop 1280
| 🔍 Offres                         [🔍 Rechercher......] [⚙ Filtres] |
| puces : (Nouvelle ✕) (Stage ✕)                                      |
| +-------------------------------+ +-------------------------------+ |
| |(Av) Titre de l'offre     (82) | |(Av) Titre de l'offre     (64) | |
| |     Entreprise                | |     Entreprise                | |
| | 📍Ville  🏠Hybride  🎓Stage   | | 📍Ville  🏢Sur site 💼Alter.  | |
| | « raison du score… » (2 lig.) | | « raison… »                   | |
| | (React)(Go)(SQL)              | | (Python)(AWS)                 | |
| | [✓ Retenir] [✕ Écarter]  ↗    | | [✓ Retenir] [✕ Écarter]  ↗    | |
| +-------------------------------+ +-------------------------------+ |

Mobile 360 (1 colonne)
| 🔍 Offres      [⚙ Filtres 2]|
| (Av) Titre             (82) |
|      Entreprise             |
| 📍Ville · 🏠 · 🎓           |
| « raison… »                 |
| [✓ Retenir ][✕ Écarter]     |
```
Carte : avatar 40, titre 2 lignes, anneau 48 à droite, méta icônes, raison 2 lignes max, chips tech (3 max + « +n »), pied : Retenir (primaire), Écarter (secondaire), lien externe `ExternalLink` 44×44. Écarter ouvre le formulaire en ligne (choix rapides en chips 44px). Après Retenir : Notice succès avec lien « Voir la candidature » `ArrowRight`. Tri : segment « Score / Récent » (`Star` / `Clock`).

### 4.4 Candidatures

- Liste/kanban : voir §3.9. En-tête : bouton primaire « Nouvelle » `Plus` (FAB mobile). Mis en avant : colonne « Entretien » (bord vert-turquoise) et badges « À faire ».
- Fiche : bandeau haut = avatar 56 + titre + entreprise + StatusBadge ; frise de progression horizontale (7 étapes `a_postuler → … → offre`, points 12px reliés ; étape courante 20px avec anneau accent ; `refus`/`sans_reponse` terminaux en rouge/gris avec icône) ; blocs : « Prochaine action » (carte avec date et icône `CalendarClock`, mise en avant bordure gauche 3px accent), échanges (timeline verticale), lettre de motivation (zone texte).

```
Fiche desktop                              Fiche mobile
| (Av56) Titre            [Entretien ✔]|   | (Av) Titre        |
|  Entreprise · 📍 Ville               |   |  Entreprise       |
| ●──●──●──◉──○──○    (frise)          |   | ●─●─●─◉─○ (frise) |
| +-- Prochaine action ---------------+|   | Prochaine action  |
| | 📅 12 déc · Relancer par mail      ||   | 📅 12 déc  ...    |
| +------------------------------------+|   | Échanges          |
| Échanges (timeline)   | Lettre        |   |  ● ✉ Mail  ...    |
|  ● ✉ Mail  · date     | [textarea]    |   | Lettre [textarea] |
| [+ Ajouter un échange]| [Enregistrer] |   | [Enregistrer]     |
```
- Création : formulaire §3.10 en une colonne (max 40rem), sections « Poste », « Suivi » ; barre d'actions collée en bas sur mobile.

### 4.5 Entreprises et Contacts

Mis en avant : avatar + nom. Liste = grille de cartes (§3.13), 1/2/3 colonnes. Carte entreprise : avatar 40, nom, ville `MapPin`, pastille `Briefcase n` (candidatures liées), chevron. Carte contact : avatar, nom, rôle, entreprise (`Building2`), boutons icône `Mail` / `Phone` 44×44 (liens `mailto:` / `tel:`, déjà dans les données seulement si présents).
Fiche : en-tête avatar 56 + nom + actions (Modifier `Pencil`, Supprimer `Trash2`) ; sections « Candidatures liées » (cartes compactes + StatusBadge) et « Contacts liés ».

```
Desktop liste                      Mobile
| 🏢 Entreprises      [+ Nouvelle]| | 🏢 Entreprises         |
| (Av) Nom      (Av) Nom  (Av)Nom | | (Av) Nom            >  |
|  📍 Ville      📍 Ville   ...    | |  📍 Ville · 💼 2       |
|  💼 2   >       💼 0   >         | | (Av) Nom            >  |
```
Vide : `Building2` / `Users` « Aucune entreprise / Aucun contact » + bouton primaire d'ajout.

### 4.6 Profil

Mis en avant : sections pliables en cartes, une par thème (identité `UserRound`, recherche `Target`, compétences `Wrench`, périodes `CalendarRange`, seuil de notification `Bell`). Seuil = curseur 0-100 avec valeur en gros (`2xl`) et pastille couleur de tranche. Barre d'actions collée en bas.

```
Desktop                           Mobile
| 👤 Profil         [Enregistrer]| | 👤 Profil               |
| [Identité]  [Recherche]        | | ▾ Identité              |
| [Compétences][Périodes]        | | ▾ Recherche             |
| (cartes 2 colonnes)            | | ▾ Compétences           |
| Seuil de notif :  72           | | Seuil :  72  ──●──      |
|                                | | [   Enregistrer   ]     |
```
Ajouter/retirer un élément de liste : boutons icône `Plus` / `X` 44px (focus rendu comme aujourd'hui).

### 4.7 Activité

Mis en avant : le statut du passage (pastille couleur + icône). Liste verticale type timeline : rail de 2px `border` à gauche, nœuds 40px.

| Statut | Fg | Icône |
|---|---|---|
| `ok` Réussi | `#6fdc96` | `CircleCheck` |
| `partiel` Partiel | `#ffc078` | `TriangleAlert` |
| `erreur` Erreur | `#ff8a89` | `CircleX` |

Moment : `matin` `Sunrise`, `midi` `Sun`, `soir` `Sunset`, `manuel` `Hand`.

```
Desktop/Mobile (même structure, carte max 40rem)
|  ◉ ✔ Matin · mardi 9 déc · 07:02           |
|  │   [🔎 48 vues] [✨ 5 nouvelles] [⏱ 2 min]|
|  ◉ ⚠ Soir · lundi 8 déc · 19:00            |
|  │   détail erreur repliable ▾              |
```
Chaque carte : tuiles-chiffres compactes (vues, nouvelles, écartées) en `StatTile` mini (icône 16, chiffre `lg`).

### 4.8 Réglages (jetons API)

Mis en avant : le bouton « Créer un jeton » et le secret affiché une seule fois. Liste de cartes jeton : icône `KeyRound` en pastille 40, nom, portées en chips (icône par portée), dernière utilisation `Clock`, bouton `Trash2` (confirmation en ligne). Secret créé : Notice warning (`TriangleAlert`) + champ lecture seule monospace + bouton `Copy` 44px (devient `Check` 2 s après copie). Vide : `KeyRound` « Aucun jeton ».

```
Desktop                           Mobile
| ⚙ Réglages        [+ Jeton]   | | ⚙ Réglages             |
| +--[🔑 Agent matin]--------+  | | [🔑 Agent matin    🗑] |
| | (offers:write)(runs:write)| | |  (offers:write) …      |
| | 🕐 il y a 2 h        🗑   | | | [+ Créer un jeton]     |
| +---------------------------+  | |                        |
```

---

## 5. Icônes (noms lucide)

- Navigation : `LayoutDashboard`, `Search`, `Kanban`, `Building2`, `Users`, `Activity`, `UserRound`, `Settings`, `LogOut`, `Ellipsis`, `Target` (marque).
- Statuts candidature : `PenLine`, `Send`, `BellRing`, `CalendarClock`, `PartyPopper`, `CircleX`, `Hourglass`.
- Statuts offre : `Sparkles`, `BookmarkCheck`, `EyeOff`, `CalendarX`.
- Score : `ArrowDown`, `Minus`, `ArrowUp`, `Star`, `CircleDashed`.
- Types d'offre : `GraduationCap` (stage), `Briefcase` (alternance, CDI, CDD, autre : `FileText` pour autre). Télétravail : `Building` (sur site), `HousePlus` (partiel), `Home` (total). Lieu `MapPin`, date `Calendar`, durée `Timer`.
- Types d'échange : `Mail` (mail), `Phone` (appel), `MessagesSquare` (entretien), `Ticket` (salon), `CircleEllipsis` (autre).
- Actions : `Plus`, `Pencil`, `Trash2`, `Check`, `X`, `ArrowRight`, `ChevronRight`, `ChevronDown`, `MoveRight` (déplacer), `ExternalLink`, `Copy`, `RotateCw` (réessayer), `SlidersHorizontal` (filtres), `Eye` / `EyeOff` (mot de passe), `Save`, `Link`, `KeyRound`, `Bell`, `AlarmClock`.
- Retenir / Écarter : `BookmarkCheck`/`Check` et `X`/`ThumbsDown` (retenir = `Check`, écarter = `X`).
- Notices : `Info`, `CircleCheck`, `TriangleAlert`, `CircleAlert`.
- Passages de l'agent : `Sunrise`, `Sun`, `Sunset`, `Hand`, `CircleCheck`, `TriangleAlert`, `CircleX`.
- Sources d'offres (champ `source` libre dans l'API : mapper par mot-clé en minuscules, sinon `Globe`) : `Globe` (défaut/site web), `Linkedin` si contient « linkedin », `Building2` si « entreprise »/« careers », `Landmark` si « france travail »/« pole emploi »/« public », `Mail` si « mail », `Rss` si « flux »/« rss », `Bot` si « agent ». Aucun logo de marque bitmap. (Les icônes de marque lucide peuvent être retirées selon la version : repli `Globe`.)
- États vides : `Inbox` (offres), `Kanban` (candidatures), `Building2`, `Users`, `Activity`, `KeyRound`, `CircleCheckBig` (rien à faire).

---

## 6. Ordre de mise en œuvre (du plus visible au moins visible)

1. Tokens (`variables.css`) : niveaux de fond, statuts, avatars, tailles d'icône, élévations, rayons, durées + bloc reduced-motion.
2. Icônes : valider `lucide-react` (sinon composant `Icon` SVG en ligne avec les ~60 tracés ci-dessus) ; composant `Icon` unique (taille, `aria-hidden`).
3. Navigation (`AppNav`) : barre latérale + barre du bas + feuille « Plus » ; layout `(app)` en grille.
4. Aujourd'hui : `StatTile` + tuile héros + cartes d'offres compactes.
5. `Badge`/`StatusBadge` avec icônes + `ScoreRing` + `CompanyAvatar`.
6. `OfferCard` et filtres repliables (page Offres).
7. Kanban (colonnes colorées, onglets mobiles) + fiche candidature (frise, timeline).
8. Entreprises, Contacts (grilles de cartes, avatars).
9. `PageHeader`, `Button`, `Notice`, `EmptyState`, `Skeleton` (appliqués partout en même temps que 4-8).
10. Formulaires (`Field`, barre d'actions collée), Profil, Connexion (halo).
11. Activité (timeline), Réglages.
12. Passe finale : reduced-motion, contrastes, 360/768/1280, focus et lecteur d'écran (pas de test navigateur fait à ce jour).

## 7. Décisions

- `lucide-react` validé par Alain (2026-12-09) : icônes importées une par une.
- Navigation regroupée, couleur info en bleu `#6cb6ff`, correspondance `source` → icône heuristique (champ libre, icône générique par défaut) : retenues telles que proposées.
