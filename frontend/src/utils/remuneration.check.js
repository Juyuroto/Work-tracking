import assert from 'node:assert/strict'
import { gratificationStage, salaireApprentissage } from './remuneration.js'

const six = gratificationStage(6, 35)
assert.equal(six.obligatoire, true)
assert.equal(six.depasse, false)
assert.equal(six.total, 4095)
assert.equal(gratificationStage(2, 35).obligatoire, false)
assert.equal(gratificationStage(2, 35).total, 0)
assert.equal(gratificationStage(7, 35).depasse, true)
assert.equal(gratificationStage(6, 35).minimumMensuel, 682.5)

assert.equal(salaireApprentissage(17, 1).minimum, 512.28)
assert.equal(salaireApprentissage(19, 2).pourcentage, 51)
assert.equal(salaireApprentissage(22, 3).pourcentage, 78)
assert.equal(salaireApprentissage(22, 3).conventionnel, true)
assert.equal(salaireApprentissage(19, 1).conventionnel, false)
assert.equal(salaireApprentissage(30, 1).minimum, 1897.35)
assert.equal(salaireApprentissage(12, 1), null)
