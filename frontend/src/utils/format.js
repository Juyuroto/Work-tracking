export const LIBELLES_STATUT = {
  nouvelle: 'Nouvelle',
  enregistree: 'Enregistrée',
  postulee: 'Postulée',
  reponse: 'Réponse reçue',
  entretien: 'Entretien',
  refusee: 'Refusée',
  acceptee: 'Acceptée',
  ecartee: 'Écartée',
}

export const LIBELLES_TYPE = {
  stage: 'Stage',
  alternance: 'Alternance',
  les_deux: 'Stage ou alternance',
}

export const LIBELLES_TELETRAVAIL = {
  '': 'Non précisé',
  non: 'Sur site',
  partiel: 'Télétravail partiel',
  total: 'Télétravail total',
}

export const libelleType = (type) => LIBELLES_TYPE[type] ?? type
export const libelleTeletravail = (valeur) => LIBELLES_TELETRAVAIL[valeur] ?? valeur

const RELATIF = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
const JOUR_MS = 86_400_000

const debutDeJour = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

const parseDate = (valeur) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valeur)) {
    const [annee, mois, jour] = valeur.split('-').map(Number)
    return new Date(annee, mois - 1, jour)
  }
  return new Date(valeur)
}

export function dateRelative(valeur, maintenant = new Date()) {
  if (!valeur) return ''
  const date = parseDate(valeur)
  if (Number.isNaN(date.getTime())) return ''
  const jours = Math.round((debutDeJour(date) - debutDeJour(maintenant)) / JOUR_MS)
  const absolu = Math.abs(jours)
  if (absolu < 7) return RELATIF.format(jours, 'day')
  if (absolu < 30) return RELATIF.format(Math.trunc(jours / 7), 'week')
  if (absolu < 365) return RELATIF.format(Math.trunc(jours / 30), 'month')
  return RELATIF.format(Math.trunc(jours / 365), 'year')
}

export function initiales(nom) {
  const mots = (nom ?? '').trim().split(/\s+/).filter(Boolean)
  if (!mots.length) return '?'
  const lettres = mots.map((mot) => [...mot].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '')
  const brut = mots.length === 1 ? [...mots[0]].filter((c) => /[\p{L}\p{N}]/u.test(c)).slice(0, 2).join('') : lettres[0] + lettres.at(-1)
  return brut ? brut.toUpperCase() : '?'
}

const NOMBRE_COULEURS = 8

export function indexCouleur(texte) {
  let hash = 5381
  for (const c of (texte ?? '').trim().toLowerCase()) hash = (hash * 33 + c.codePointAt(0)) >>> 0
  return hash % NOMBRE_COULEURS
}

const PASSE_MAX_MS = 45 * 60_000

export function passeEnCours(recherche) {
  const prise = Date.parse(recherche?.passe_prise_le)
  if (Number.isNaN(prise) || Date.now() - prise > PASSE_MAX_MS) return false
  const fin = Date.parse(recherche.derniere_passe?.le)
  return Number.isNaN(fin) || prise > fin
}

export function dureeDepuis(iso, maintenant = Date.now()) {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const min = Math.max(0, Math.floor((maintenant - t) / 60_000))
  if (min < 1) return 'moins d’1 min'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} j`
}

export function libelleDate(c, maintenant = Date.now()) {
  const depuis = (iso) => dureeDepuis(iso, maintenant)
  const ilYA = (iso) => (depuis(iso) ? `il y a ${depuis(iso)}` : '')
  switch (c.etape) {
    case 'a_preparer':
      return 'à préparer'
    case 'brouillon':
      return c.brouillon_maj_le ? `brouillon modifié ${ilYA(c.brouillon_maj_le)}`.trim() : 'lettre prête'
    case 'envoyee':
      return `envoyée ${ilYA(c.dernier_envoi_le)}${c.envoyee_a ? ` à ${c.envoyee_a}` : ''}`.trim()
    case 'a_relancer':
      return depuis(c.relance_le) ? `à relancer depuis ${depuis(c.relance_le)}` : 'à relancer'
    case 'reponse':
      return `réponse ${ilYA(c.derniere_reponse?.le)}`.trim()
    case 'entretien':
      return `entretien, mis à jour ${ilYA(c.maj_le)}`.trim()
    default:
      return `terminée ${ilYA(c.maj_le)}`.trim()
  }
}

export const texteSuppression = (offre) =>
  `« ${offre.titre} » chez ${offre.entreprise} sera effacée avec sa lettre et son CV adaptés, son brouillon, l'historique des envois et les réponses reçues. Si la veille retrouve l'offre plus tard, elle reviendra comme une nouvelle offre.`
