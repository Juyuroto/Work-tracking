export const SEUIL_COMPARAISON = 5

const LIBELLES_CANAL = { mail: 'Mail', formulaire: 'Formulaire' }
const LIBELLES_ORIGINE = { offre: 'Réponses à des annonces', spontanee: 'Candidatures spontanées' }
const LIBELLES_TYPE_ENTRETIEN = { visio: 'Visio', telephone: 'Téléphone', sur_place: 'Sur place' }

const FORMAT_ENTRETIEN = new Intl.DateTimeFormat('fr', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})
const FORMAT_SEMAINE = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short' })

export const libelleTypeEntretien = (type) => LIBELLES_TYPE_ENTRETIEN[type] ?? type

export function dateEntretien(le) {
  const date = new Date(le)
  return Number.isNaN(date.getTime()) ? '' : FORMAT_ENTRETIEN.format(date)
}

export function dateCourte(jour) {
  const [annee, mois, j] = String(jour).split('-').map(Number)
  const date = new Date(annee, (mois || 1) - 1, j || 1)
  return Number.isNaN(date.getTime()) ? '' : FORMAT_SEMAINE.format(date)
}

export const lienSur = (url) => (/^https?:\/\//i.test(url ?? '') ? url : '')

const reponses = (n) => `${n} réponse${n > 1 ? 's' : ''}`

export function ceQuiMarche(stats) {
  if (!stats || (stats.total_envoyees ?? 0) < SEUIL_COMPARAISON) return []
  const groupes = [
    ...(stats.par_origine ?? []).map((g) => ({ ...g, nom: LIBELLES_ORIGINE[g.cle] ?? g.cle })),
    ...(stats.par_canal ?? []).map((g) => ({ ...g, nom: LIBELLES_CANAL[g.cle] ?? g.cle })),
    ...(stats.par_source ?? []).filter((g) => !/spontan/i.test(g.source)).map((g) => ({ ...g, nom: g.source })),
  ]
  return groupes
    .filter((g) => g.nom && g.envoyees >= 2)
    .sort((a, b) => b.reponses / b.envoyees - a.reponses / a.envoyees || b.envoyees - a.envoyees)
    .slice(0, 3)
    .map((g) => `${g.nom} : ${reponses(g.reponses)} sur ${g.envoyees}`)
}
