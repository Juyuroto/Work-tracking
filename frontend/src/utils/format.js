export const LIBELLES_STATUT = {
  nouvelle: 'Nouvelle',
  enregistree: 'Enregistrée',
  postulee: 'Postulée',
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
