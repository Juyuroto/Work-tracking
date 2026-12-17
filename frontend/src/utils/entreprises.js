import { SECTEURS } from './domaines.js'

export const SECTEUR_DEFAUT = 'Informatique et numérique'
export const MAX_ANALYSE = 5

const normaliser = (texte) => (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function secteurProche(domaine, noms) {
  const cherche = normaliser((domaine ?? '').split(',')[0])
  const trouve = cherche && SECTEURS.find((s) => s.domaines.some((d) => normaliser(d) === cherche))?.nom
  return noms.includes(trouve) ? trouve : noms.includes(SECTEUR_DEFAUT) ? SECTEUR_DEFAUT : (noms[0] ?? '')
}

export function lieuValide(lieu) {
  return /^(\d{2}|2[AB]|97\d|\d{5})$/i.test(lieu.trim())
}

export const filtrerEntreprises = (entreprises, filtre) => {
  const terme = normaliser(filtre)
  if (!terme) return entreprises
  return entreprises.filter((e) => [e.nom, e.ville, e.activite].some((c) => normaliser(c).includes(terme)))
}
