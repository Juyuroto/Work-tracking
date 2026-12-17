export const REPERES = ['poste', 'entreprise', 'nom', 'Type', 'de_type']

export const EXEMPLE = {
  poste: 'Technicien réseau',
  entreprise: 'Cdiscount',
  nom: 'Camille Martin',
  Type: 'Stage',
  de_type: 'de stage',
}

export const appliquer = (modele, valeurs = EXEMPLE) =>
  (modele ?? '').replace(/\{(\w+)\}/g, (repere, cle) => (cle in valeurs ? valeurs[cle] : repere))

const sansAccents = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const SEPARATEURS = '[-–—:|,]'
const MENTION_HF = new RegExp(
  `\\s*(?:${SEPARATEURS}\\s*)?[(\\[]?\\s*(?<![\\p{L}\\d])[HF]\\s*/\\s*[HF](?:\\s*/\\s*X)?(?![\\p{L}\\d/])\\s*[)\\]]?`,
  'giu',
)
const PREFIXE_TYPE = new RegExp(`^(?:stage|alternance)\\s*[-–—:|]\\s*`, 'i')
const BORDS = new RegExp(`^[\\s\\-–—:|,]+|[\\s\\-–—:|,]+$`, 'g')

export const titrePropre = (titre) => {
  const original = (titre ?? '').trim()
  const propre = original
    .replace(/\s+/g, ' ')
    .replace(MENTION_HF, ' ')
    .replace(PREFIXE_TYPE, '')
    .replace(BORDS, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^(STAGE|ALTERNANCE)(?![\p{L}\d])/u, (mot) => mot[0] + mot.slice(1).toLowerCase())
  return propre || original
}

const valeursOffre = (offre, nom) => {
  const alternance = offre.type === 'alternance'
  const type = alternance ? 'Alternance' : 'Stage'
  const poste = titrePropre(offre.titre)
  const repete = (alternance ? /^alternan(?:ce|te?)(?![\p{L}\d])/u : /^(?:stage|stagiaire)(?![\p{L}\d])/u).test(sansAccents(poste))
  return {
    poste,
    entreprise: offre.entreprise,
    nom,
    Type: type,
    de_type: alternance ? "d'alternance" : 'de stage',
    repete,
  }
}

export const remplirOffre = (modele, offre, nom) => {
  const { repete, ...valeurs } = valeursOffre(offre, nom)
  const sansType = repete ? modele.replace(/\{Type\}\s*[–—-]?\s*(?=\{poste\})/g, '') : modele
  return appliquer(sansType, valeurs).trim()
}

export const MODELE_SPONTANEE_OBJET = 'Candidature spontanée – {Type}'
export const MODELE_SPONTANEE_CORPS = [
  'Bonjour,',
  "Je vous envoie ma demande {de_type} chez {entreprise}. C'est une candidature spontanée.",
  'Vous trouverez mon CV et ma lettre de motivation en pièces jointes. Je suis disponible pour en parler, sur place ou à distance.',
  'Cordialement,\n{nom}',
].join('\n\n')
