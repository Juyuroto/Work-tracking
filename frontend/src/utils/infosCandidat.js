const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const GROUPES_INTERNATIONAL = [2, 1, 2, 2, 2, 2]
const CHIFFRES_MAX = 10
const CHIFFRES_MAX_INTERNATIONAL = 11

export const DUREE_MAX = 36
export const PRETENTIONS_CHIFFRES_MAX = 6
export const OPTIONS_DISPONIBILITE = ['Disponible', 'Non disponible']
export const OPTIONS_PERMIS = ['Permis B', 'Permis B et véhicule', 'Pas de permis']
export const OPTIONS_MOBILITE = ['Ville seulement', 'Région', 'France entière', 'International']
export const OPTIONS_AUTORISATION = ['Oui', 'Non']
export const OPTIONS_CIVILITE = ['Monsieur', 'Madame', 'Autre']
export const OPTIONS_NIVEAU_ETUDES = ['Bac', 'Bac+1', 'Bac+2', 'Bac+3', 'Bac+4', 'Bac+5', 'Bac+6 et plus']
export const OPTIONS_HANDICAP = ['Non', 'Oui', 'Je préfère ne pas répondre']

export const chiffres = (saisie, max) => String(saisie ?? '').replace(/\D/g, '').slice(0, max)

export function formaterTelephone(saisie) {
  const international = /^\s*\(?\s*\+/.test(String(saisie ?? ''))
  const tous = chiffres(saisie, international ? CHIFFRES_MAX_INTERNATIONAL : CHIFFRES_MAX)
  const groupes = []
  for (let debut = 0, rang = 0; debut < tous.length; rang++) {
    const taille = international ? GROUPES_INTERNATIONAL[rang] : 2
    groupes.push(tous.slice(debut, debut + taille))
    debut += taille
  }
  return (international ? '+' : '') + groupes.join(' ')
}

export const positionCurseur = (formate, significatifs) => {
  let vus = 0
  for (let i = 0; i < formate.length; i++) {
    if (vus === significatifs) return i
    if (formate[i] !== ' ') vus++
  }
  return formate.length
}

export const compterSignificatifs = (saisie) => formaterTelephone(saisie).replace(/ /g, '').length

const nettoyerTexte = (chaine) => String(chaine ?? '').replace(/[\u00A0\u202F]/g, ' ').trim()

export function lireTelephone(chaine) {
  const texte = nettoyerTexte(chaine)
  return texte === formaterTelephone(texte) ? { valeur: texte, inconnue: '' } : { valeur: '', inconnue: texte }
}

export function lireCodePostal(chaine) {
  const texte = nettoyerTexte(chaine)
  return /^\d{1,5}$/.test(texte) || !texte ? { valeur: texte, inconnue: '' } : { valeur: '', inconnue: texte }
}

export function trouverOption(valeur, options) {
  const cherchee = String(valeur ?? '').trim().toLowerCase()
  return cherchee ? (options.find((option) => option.toLowerCase() === cherchee) ?? '') : ''
}

const dateIso = (jour, mois, annee) => {
  const date = new Date(Date.UTC(annee, mois - 1, jour))
  if (date.getUTCFullYear() !== annee || date.getUTCMonth() !== mois - 1 || date.getUTCDate() !== jour) return ''
  return `${String(annee).padStart(4, '0')}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`
}

const dateLisible = (iso) => {
  const [, annee, mois, jour] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) ?? []
  return annee && dateIso(Number(jour), Number(mois), Number(annee)) ? `${Number(jour)} ${MOIS[Number(mois) - 1]} ${annee}` : ''
}

export const dateValide = (iso) => dateLisible(iso) !== ''

export function lireDisponibilite(chaine) {
  const texte = nettoyerTexte(chaine)
  if (!texte) return { option: '', date: '', inconnue: '' }
  const option = trouverOption(texte, OPTIONS_DISPONIBILITE)
  if (option) return { option, date: '', inconnue: '' }
  const [, jour, nomMois, annee] = /^disponible à partir du (\d{1,2}) (\S+) (\d{4})$/i.exec(texte) ?? []
  const mois = MOIS.indexOf((nomMois ?? '').toLowerCase()) + 1
  const date = mois ? dateIso(Number(jour), mois, Number(annee)) : ''
  return date ? { option: 'Disponible', date, inconnue: '' } : { option: '', date: '', inconnue: texte }
}

export function ecrireDisponibilite(option, date = '') {
  const lisible = option === 'Disponible' ? dateLisible(date) : ''
  return lisible ? `Disponible à partir du ${lisible}` : option
}

export const normaliserDuree = (saisie) => {
  const nombre = Number(chiffres(saisie, 2))
  return nombre ? String(Math.min(nombre, DUREE_MAX)) : ''
}

export function lireDuree(chaine) {
  const texte = nettoyerTexte(chaine)
  const [, nombre] = /^(\d{1,2}) mois$/.exec(texte) ?? []
  const valeur = nombre && normaliserDuree(nombre) === String(Number(nombre)) ? String(Number(nombre)) : ''
  return { valeur, inconnue: valeur || !texte ? '' : texte }
}

export const ecrireDuree = (valeur) => (valeur ? `${valeur} mois` : '')

export const normaliserPretentions = (saisie) => String(Number(chiffres(saisie, PRETENTIONS_CHIFFRES_MAX)) || '')

export function lirePretentions(chaine) {
  const texte = nettoyerTexte(chaine)
  const [, nombre] = /^(\d{1,3}(?: \d{3})*|\d+) € brut \/ mois$/.exec(texte) ?? []
  const valeur = nombre ? normaliserPretentions(nombre) : ''
  return { valeur, inconnue: valeur || !texte ? '' : texte }
}

export const ecrirePretentions = (valeur) => (valeur ? `${valeur.replace(/\B(?=(\d{3})+$)/g, ' ')} € brut / mois` : '')
