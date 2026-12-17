const FORMES = new Set(['sa', 'sas', 'sasu', 'sarl', 'eurl', 'snc', 'scop', 'gmbh', 'inc', 'ltd', 'llc', 'se'])

export const normaliserEntreprise = (nom) =>
  (nom ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((mot) => mot && !FORMES.has(mot))
    .join(' ')

export function memeEntreprise(a, b) {
  const x = normaliserEntreprise(a)
  const y = normaliserEntreprise(b)
  const [court, long] = x.length <= y.length ? [x, y] : [y, x]
  if (court.length < 3) return false
  return long === court || long.startsWith(`${court} `)
}

export const offresDeEntreprise = (entreprise, offres) =>
  offres.filter((o) => o.statut !== 'ecartee' && memeEntreprise(entreprise, o.entreprise))

const deuxChiffres = (n) => String(n).padStart(2, '0')

export const aujourdhui = (date = new Date()) =>
  `${date.getFullYear()}-${deuxChiffres(date.getMonth() + 1)}-${deuxChiffres(date.getDate())}`

export function ajouterJours(iso, jours) {
  const [annee, mois, jour] = iso.split('-').map(Number)
  return aujourdhui(new Date(annee, mois - 1, jour + jours))
}

export const aRecontacter = (contacts, auj) =>
  contacts.filter((c) => c.relance_le && c.relance_le <= auj).sort((a, b) => a.relance_le.localeCompare(b.relance_le))

export const donneesContact = (c, modifs = {}) => ({
  nom: c.nom,
  entreprise: c.entreprise ?? '',
  poste: c.poste ?? '',
  email: c.email ?? '',
  telephone: c.telephone ?? '',
  linkedin: c.linkedin ?? '',
  notes: c.notes ?? '',
  relance_le: c.relance_le ?? null,
  dernier_echange_le: c.dernier_echange_le ?? null,
  ...modifs,
})

export const lienMailMessage = (email, objet, texte) =>
  `mailto:${email}?subject=${encodeURIComponent(objet ?? '')}&body=${encodeURIComponent((texte ?? '').replace(/\r?\n/g, '\r\n'))}`
