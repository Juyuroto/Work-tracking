export const REPERES = ['poste', 'entreprise', 'nom', 'Type', 'de_type']

export const EXEMPLE = {
  poste: 'Technicien réseau',
  entreprise: 'Cdiscount',
  nom: 'Alain Corazzini',
  Type: 'Stage',
  de_type: 'de stage',
}

export const appliquer = (modele, valeurs = EXEMPLE) =>
  (modele ?? '').replace(/\{(\w+)\}/g, (repere, cle) => (cle in valeurs ? valeurs[cle] : repere))
