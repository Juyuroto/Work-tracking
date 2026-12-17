const REPERE = /^Repère/

const masque = (auto, claude) =>
  auto.ou === claude.ou &&
  REPERE.test(auto.probleme ?? '') &&
  Boolean(auto.extrait) &&
  Boolean(claude.extrait?.includes(auto.extrait)) &&
  (auto.gravite === 'bloquant' || claude.gravite !== 'bloquant')

export const problemesAffiches = (controle) => {
  const automatiques = controle?.automatiques ?? []
  const deClaude = (controle?.problemes ?? []).filter((p) => !automatiques.some((a) => masque(a, p)))
  return [...automatiques, ...deClaude]
}
