export const COLONNES = [
  { cle: 'brouillons', libelle: 'Brouillons', icone: 'crayon', etapes: ['a_preparer', 'brouillon'] },
  { cle: 'envoyees', libelle: 'Envoyées', icone: 'envoyer', etapes: ['envoyee'] },
  { cle: 'a_relancer', libelle: 'À relancer', icone: 'eclair', etapes: ['a_relancer'] },
  { cle: 'reponses', libelle: 'Réponses', icone: 'mail', etapes: ['reponse'] },
  { cle: 'entretiens', libelle: 'Entretiens', icone: 'contacts', etapes: ['entretien'] },
  { cle: 'terminees', libelle: 'Terminées', icone: 'coche', etapes: ['terminee'] },
]

export const colonneDe = (etape) => COLONNES.find((c) => c.etapes.includes(etape)) ?? COLONNES[0]

export const libelleAction = (etape) => (etape === 'a_relancer' ? 'Relancer' : 'Reprendre')
