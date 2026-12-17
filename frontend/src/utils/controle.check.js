import assert from 'node:assert/strict'
import { problemesAffiches } from './controle.js'

const repere = (gravite, ou = 'lettre', extrait = '[Entreprise]') => ({ gravite, ou, extrait, probleme: `Repère non rempli : ${extrait}` })
const claude = (gravite, ou = 'lettre', extrait = 'Chez [Entreprise], je') => ({ gravite, ou, extrait, probleme: 'Oubli' })
const nombre = (automatiques, problemes) => problemesAffiches({ automatiques, problemes }).length

assert.equal(nombre([repere('bloquant')], [claude('bloquant')]), 1)
assert.equal(nombre([repere('attention', 'cv')], [claude('bloquant', 'cv')]), 2)
assert.equal(nombre([repere('attention', 'cv')], [claude('attention', 'cv')]), 1)
assert.equal(nombre([repere('bloquant', 'lettre')], [claude('bloquant', 'mail')]), 2)
assert.equal(nombre([repere('bloquant', 'lettre', '')], [claude('bloquant', 'lettre', '')]), 2)
assert.equal(nombre([{ gravite: 'attention', ou: 'lettre', extrait: 'très très', probleme: 'Mot répété : « très très »' }], [claude('attention', 'lettre', 'très très bien')]), 2)
assert.equal(nombre([], []), 0)
console.log('controle.check.js : ok')
