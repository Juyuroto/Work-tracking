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

const valeursOffre = (offre, nom) => {
  const alternance = offre.type === 'alternance'
  const type = alternance ? 'Alternance' : 'Stage'
  const repete = sansAccents(offre.titre ?? '').startsWith(sansAccents(type))
  return {
    poste: offre.titre,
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
  'Dans le cadre de ma recherche {de_type}, je me permets de vous adresser une candidature spontanée au sein de {entreprise}.',
  'Vous trouverez ci-joint mon CV ainsi que ma lettre de motivation.',
  'Je reste à votre disposition pour échanger à ce sujet.',
  'Cordialement,\n{nom}',
].join('\n\n')
