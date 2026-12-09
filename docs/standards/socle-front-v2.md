# Socle visuel du front v2

Complète la charte `design-v2.md`. Règles du code : aucun commentaire, aucun attribut `style` (CSP), aucune couleur/taille/espacement en dur hors `variables.css` (uniquement `var(--token)`), mobile-first avec `@media (min-width: 768px)` et `1280px`. Composants importés via `@/components/...`, helpers `lib/` avec l'extension `.ts` (`@/lib/visual.ts`).

## Règles transverses

- Icône décorative : sans `label` (`aria-hidden` d'office). Icône seule : `label` ou `aria-label` du bouton.
- Cibles interactives ≥ 44 px (`Button`, `ButtonLink` s'en chargent).
- Jamais l'information par la couleur seule : `StatusBadge` (icône + texte), `ScoreRing` (nombre + `aria-label`).
- Carte cliquable : un seul lien principal `.card__link` (étiré sur la carte) ; chaque élément interactif secondaire de la carte porte `.card__action`. Aucun bouton dans un lien.
- Couleur dynamique : classes `tone-*`, classes de `ScoreRing`/`CompanyAvatar`, ou attributs SVG.
- `:hover`/`:focus`/`[aria-current]` ne changent ni `font-weight`, ni `border-width`, ni `padding`, ni dimensions.
- Classes des CSS de page préfixées par le nom du composant. Un champ rendu dans `Field` garde `className="control"`.
- `.card`, `.stat-tile`, `.notice` jouent déjà l'animation `rise-in` ; les durées passent à 0 sous `prefers-reduced-motion` via les tokens.
- Texte sur fond `accent-soft` : `--color-accent-hover`, pas `--color-accent`.
- Fichiers partagés (`components/`, `lib/`, `hooks/`, `variables.css`, `global.css`, CSS partagés) : pas de modification depuis une page ; une icône, un token ou une variante manquants s'ajoutent au socle.

## Composants UI (`@/components/ui/…`)

| Composant | Props | Exemple |
|---|---|---|
| `Icon` | `name: IconName`, `size?: 'sm'\|'md'\|'lg'\|'xl'` (16/20/24/32), `label?`, `spin?`, `className?` | `<Icon name="MapPin" size="sm" />` |
| `Button` | props de `<button>` + `variant?: 'primary'\|'secondary'\|'ghost'\|'danger'\|'danger-solid'` (défaut `secondary`), `icon?`, `iconOnly?` (rond 44×44, `aria-label` obligatoire), `block?`, `large?`, `pending?`, `pendingLabel?`, `ref` ; `type="button"` par défaut | `<Button variant="primary" icon="Plus" onClick={…}>Nouvelle</Button>` |
| `ButtonLink` | rendu de `Button` en `<Link>` (props `next/link` + `variant`, `icon`, `iconOnly`, `block`, `large`) | `<ButtonLink href="/offres" variant="primary" icon="ArrowRight">Voir</ButtonLink>` |
| `Badge` | `tone: Tone`, `icon?`, `compact?` (icône seule 28×28, `label` obligatoire), `label?`, `children` | `<Badge tone="warning" icon="AlarmClock">À faire</Badge>` |
| `StatusBadge` | `kind: 'application'\|'offer'`, `status`, `compact?` | `<StatusBadge kind="application" status={a.status} />` |
| `ScoreRing` | `score: number\|null\|undefined`, `size?: 'md'\|'lg'` (48/72) ; `role="img"` + `aria-label` | `<ScoreRing score={offer.score} />` |
| `ScoreBar` | `score` ; barre 64×8 + nombre, pour listes denses | `<ScoreBar score={s} />` |
| `CompanyAvatar` | `name`, `size?: 'sm'\|'md'\|'lg'` (28/40/56) ; décoratif, toujours le nom en texte à côté | `<CompanyAvatar name={company.name} />` |
| `StatTile` | `label`, `value?: number\|string` (texte possible : « il y a 2 h » ; `undefined` sans `isLoading` affiche « — », nom accessible « <libellé> : indisponible »), `icon`, `tone?` (défaut `accent`), `href?` (tuile-lien, `aria-label="label : n"`), `size?: 'default'\|'hero'\|'compact'`, `isLoading?`, `children?` (slot d’action sous le libellé) | `<StatTile label="Relances" value={2} icon="BellRing" tone="relancee" href="/candidatures" />` |
| `EmptyState` | `icon`, `title`, `description?`, `headingLevel?: 1\|2\|3` ; seul bloc à largeur limitée | `<EmptyState icon="Inbox" title="Aucune offre" />` |
| `Skeleton` | `shape?: 'line'\|'number'\|'circle'\|'tile'\|'card'`, `count?` ; décoratif | `<div className="grid-cards"><Skeleton count={3} /></div>` |
| `Notice` | `tone: 'danger'\|'success'\|'info'\|'warning'` ; icône automatique ; seul `danger` a `role="alert"` | `<Notice tone="warning">…</Notice>` |
| `Field` / `TextField` / `SelectField` | + `icon?` ; `Field` + `trailing?` (zone 44 px à droite) ; erreur avec icône | |
| `Section` | + `icon?` | `<Section title="Candidatures liées" icon="Briefcase" action={…}>` |
| `EntityList` | `items: { key, href, title, meta, badge?, avatar?: string, icon?, details?: { icon, text }[] }[]` ; cartes cliquables dans `.grid-cards` ; `badge` accepte des liens `mailto:`/`tel:` | |
| `QueryState` | + `skeleton?: ReactNode` (défaut : 3 cartes squelettes) ; « Réessayer » avec `RotateCw` | |
| `Checkbox`, `ListEditor`, `ConfirmDelete`, `SearchForm`, `LoadMore`, `NotFoundNotice`, `FormFeedback`, `LiveRegion` | API inchangées, restylées | |

`Tone` = `neutral|info|success|warning|danger|accent` + statuts de candidature (`a_postuler|envoyee|relancee|entretien|offre|refus|sans_reponse`) + statuts d'offre (`nouvelle|retenue|ecartee|expiree`).

## Layout (`@/components/layout/…`)

- `PageHeader` : `title` (`<h1>`, une ligne, ellipsis), `description?` (`sm`, sur la même ligne dès 768 px, masquée en dessous), `icon?` (pastille accent).
- Layout `(app)` : `AppShell` rend la navigation et `<main id="contenu" class="page app-shell__main">`. Les pages n'ajoutent pas de `<main>`, ni marge de barre latérale, ni `max-width`, ni `margin: auto`.
- Navigation : barre du bas < 768 px (feuille « Plus » en `<dialog>` modal : focus piégé, Échap, focus rendu à « Plus ») ; barre latérale repliée (72 px, icônes) de 768 à 1023 px ; barre latérale 240 px dès 1024 px. Entrées dans `lib/navigation.ts`.

## Classes utilitaires (`global.css`)

- Pleine largeur : `.page` (padding `--page-padding` = `clamp(1rem, 2.5vw, 2.5rem)`, gap `--page-gap`) ; `.grid-cards` (`repeat(auto-fill, minmax(min(100%, var(--grid-card-min)), 1fr))`, min 17rem) ; `.grid-tiles` (min 8rem) ; `.grid-tiles--3` (3 colonnes sur mobile, auto-fill dès 768). Seule exception de largeur : `.measure` (70ch, long texte) ; leur conteneur reste pleine largeur.
- Densité : `--page-padding` `clamp(0.75rem, 2vw, 1.5rem)`, `--page-gap` `clamp(0.75rem, 1.5vw, 1.25rem)`, `.card` padding 12 px (16 px dès 768), `.stat-tile` padding 12 px.
- Cartes : `.card`, `.card--interactive`, `.card--muted`, `.card--sunken` (colonne de kanban), `.card__link`, `.card__action`.
- Méta et puces : `.meta`, `.meta-list`, `.chip`, `.chip-list`, `.icon-pill`, `.icon-pill--sm` (`<span className="icon-pill tone-entretien"><Icon …/></span>`).
- Tons : `.tone-*` définit `--pill-fg` et `--pill-bg` ; pour un bord coloré par statut : `.tone-<statut>` sur l'élément + `border-top: var(--border-width-accent) solid var(--pill-fg)`. Passages de l'agent : `tone-${RUN_STATUS_TONES[status]}`.
- Formulaires : `.control` (48 px), `.control--multiline`, `.form-actions` (collée en bas sur mobile, statique dès 768, en dernier dans le `<form>`).
- Texte : `.truncate`, `.clamp-2`, `.text-muted`, `.sr-only`/`.visually-hidden`. Chiffres en `tabular-nums` partout. `.auth-page` (connexion).

## Tokens (`variables.css`)

Fonds `--color-bg-nav|bg|surface-sunken|surface|surface-raised|surface-hover|field-bg` ; bordures `--color-border|border-raised|border-strong|border-hover` ; texte `--color-text|title|text-muted` ; accent `--color-accent|accent-hover|accent-active|accent-soft|on-accent`, `--color-focus` ; sémantique `--color-success|warning|danger|info|on-danger`, `--tone-{neutral,info,success,warning,danger}-{fg,bg}` ; statuts `--status-<nom>-{fg,bg}` ; scores `--score-{low,medium,good,excellent,none}` ; avatars `--avatar-{0..7}-{bg,fg}` ; typo `--font-size-{xs,sm,base,lg,xl,2xl,3xl}`, `--font-weight-{regular,medium,bold}`, `--line-height-{base,tight,none}`, `--font-mono` ; espaces `--space-{1,2,3,4,5,6,8,10,12}` ; rayons `--radius-{sm,md,lg,pill,round}` ; bordures `--border-width|border-width-strong|border-width-accent`, `--focus-ring-width|offset` ; élévation `--elevation-{0..3}`, `--gradient-{halo,hero,shimmer}` ; mouvement `--duration-{fast,base,gauge,skeleton,spin}`, `--ease-out`, `--rise-distance`, `--lift-hover`, `--transition-colors|lift` ; tailles `--icon-{sm,md,lg,xl}`, `--size-touch|field|pill-icon|badge|checkbox|tile-min|empty-icon`, `--size-avatar-{sm,md,lg}`, `--size-ring-{md,lg}` ; mise en page `--sidebar-width|sidebar-width-collapsed|bottom-nav-height|safe-bottom|page-padding|page-gap|measure|grid-card-min|grid-tile-min|kanban-col-width|form-max-width|auth-max-width|empty-max-width|textarea-min-height` ; `--opacity-disabled`, `--z-raised|nav|skip-link`.

## Helpers `lib/`

- `score.ts` : `scoreLevel(score)` → `{ tone: 'low'|'medium'|'good'|'excellent'|'none', label, icon }` (0-39, 40-59, 60-79, 80-100) ; `scoreDescription`, `clampScore`, `isRated`.
- `avatar.ts` : `avatarIndex(name)`, `avatarInitial(name)`.
- `visual.ts` : `Tone`, `SemanticTone`, `APPLICATION_STATUS_ICONS`, `OFFER_STATUS_ICONS`, `INTERACTION_ICONS`, `OFFER_KIND_ICONS`, `APPLICATION_KIND_ICONS`, `REMOTE_ICONS`, `RUN_STATUS_ICONS`, `RUN_STATUS_TONES`, `RUN_KIND_ICONS`, `offerSourceIcon(source)` (heuristique, `Globe` par défaut).
- `navigation.ts` : `MAIN_LINKS`, `SECONDARY_LINKS`, `isActive`.
- `icons.ts` : `IconName`, `ICON_NAMES`. Une icône manquante s'ajoute dans `ICON_NAMES` et dans `Icon.tsx` (vérifié par `tsc`). `Linkedin` n'existe pas dans lucide 1.89 (repli `Globe`).
- `format.ts` : `formatRelative(date: string | Date, now?: Date)` → « il y a 2 h », « hier », « demain », « dans 3 j » (`Intl.RelativeTimeFormat` fr, style court, `numeric: 'auto'`).
- Libellés : `labels.ts`.

## Par page

- Aujourd'hui : `StatTile size="hero"` (offres à examiner + `ButtonLink` primaire), 3 `StatTile` en `.grid-tiles--3` (relances `BellRing`/`relancee`, à postuler `PenLine`, entretiens `CalendarClock`/`entretien`) avec `href` et `isLoading` ; offres en cartes compactes (`CompanyAvatar`, `ScoreRing`) ; compteurs par statut en `StatTile` ; vide `CircleCheckBig` ; dernier passage avec `RUN_STATUS_ICONS`.
- Offres : `.card` en `.grid-cards` (`CompanyAvatar`, titre `.clamp-2`, `ScoreRing`, `.meta-list` avec `MapPin`/`REMOTE_ICONS`/`OFFER_KIND_ICONS`, raison `.clamp-2`, `.chip-list` 3 max + « +n », Retenir primaire, Écarter, lien externe `ExternalLink` `iconOnly` `.card__action`) ; filtres repliables `SlidersHorizontal` ; vide `Inbox`.
- Candidatures : colonnes `.card--sunken` bordées par `.tone-<statut>`, en-tête icône + libellé + compteur, cartes avec `CompanyAvatar size="sm"`, « À faire » `Badge tone="warning" icon="AlarmClock"`, `select` + bouton `MoveRight` `iconOnly` ; onglets de statut sur mobile ; vide `Kanban`. Fiche : avatar `lg` + `StatusBadge`, frise de progression, carte « Prochaine action », lettre en `.measure`. Création : `Section icon`, `.form-actions`.
- Entreprises, Contacts : `EntityList` avec `avatar` et `details` ; contacts : `Mail`/`Phone` `iconOnly` dans `badge` ; fiches avec avatar `lg`, `Pencil`/`Trash2` (`ConfirmDelete`), sections liées avec `StatusBadge` ; vide `Building2`/`Users`.
- Profil : sections en cartes (`UserRound`, `Target`, `Wrench`, `CalendarRange`, `Bell`), seuil avec valeur en `--font-size-2xl` + `scoreLevel(seuil)`, `.form-actions`.
- Activité : frise avec `.icon-pill tone-${RUN_STATUS_TONES[s]}` et `RUN_KIND_ICONS`, chiffres en `StatTile size="compact"`, erreur repliée ; vide `Activity`.
- Réglages : cartes de jeton (`icon-pill` `KeyRound`, droits en `.chip`, `Clock` en `.meta`, `ConfirmDelete`), secret dans `Notice tone="warning"` + `--font-mono` + `Copy` (→ `Check` ~2 s), « Créer un jeton » primaire dans `PageHeader` ; vide `KeyRound`.
- Connexion : faite dans le socle (carte centrée, halo, `Mail`/`Lock`, œil `Eye`/`EyeOff` avec `aria-pressed`).
