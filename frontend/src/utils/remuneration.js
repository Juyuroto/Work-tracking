export const GRATIFICATION_HORAIRE_2026 = 4.5
export const HEURES_PAR_JOUR = 7
export const JOURS_PAR_MOIS = 22
export const HEURES_PAR_MOIS = HEURES_PAR_JOUR * JOURS_PAR_MOIS
export const SEUIL_GRATIFICATION_HEURES = 309
export const STAGE_MAX_HEURES = 924
export const STAGE_MAX_MOIS = 6
export const SEMAINES_PAR_MOIS = 52 / 12

export const SMIC_BRUT_MENSUEL_2026 = 1897.35
export const SEUIL_MINIMUM_CONVENTIONNEL = 21
export const TRANCHES_AGE = [
  { jusqua: 17, nom: '16-17 ans' },
  { jusqua: 20, nom: '18-20 ans' },
  { jusqua: 25, nom: '21-25 ans' },
  { jusqua: Infinity, nom: '26 ans et plus' },
]
export const POURCENTAGES_APPRENTISSAGE = {
  1: [27, 43, 53, 100],
  2: [39, 51, 61, 100],
  3: [55, 67, 78, 100],
}

const arrondi = (n) => Math.round(n * 100) / 100

export function gratificationStage(mois, heuresParSemaine) {
  const heuresMois = Math.max(0, heuresParSemaine) * SEMAINES_PAR_MOIS
  const heures = Math.round(Math.max(0, mois) * heuresMois)
  const obligatoire = heures >= SEUIL_GRATIFICATION_HEURES
  return {
    heures,
    minimumMensuel: arrondi(heuresMois * GRATIFICATION_HORAIRE_2026),
    total: obligatoire ? arrondi(heures * GRATIFICATION_HORAIRE_2026) : 0,
    obligatoire,
    depasse: heures > STAGE_MAX_HEURES || mois > STAGE_MAX_MOIS,
  }
}

export function salaireApprentissage(age, annee) {
  if (!POURCENTAGES_APPRENTISSAGE[annee] || !Number.isFinite(age) || age < 16) return null
  const rang = TRANCHES_AGE.findIndex((t) => age <= t.jusqua)
  const pourcentage = POURCENTAGES_APPRENTISSAGE[annee][rang]
  return {
    pourcentage,
    tranche: TRANCHES_AGE[rang].nom,
    minimum: arrondi((SMIC_BRUT_MENSUEL_2026 * pourcentage) / 100),
    conventionnel: age >= SEUIL_MINIMUM_CONVENTIONNEL,
  }
}
