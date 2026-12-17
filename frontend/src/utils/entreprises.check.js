import assert from 'node:assert/strict'
import { filtrerEntreprises, lieuValide, secteurProche } from './entreprises.js'

const noms = ['Informatique et numérique', 'Finance et comptabilité']
assert.equal(secteurProche('Comptabilité, Audit', noms), 'Finance et comptabilité')
assert.equal(secteurProche('Truc inconnu', noms), 'Informatique et numérique')
assert.equal(secteurProche('', noms), 'Informatique et numérique')

for (const ok of ['33', '2A', '2b', '974', '33000', ' 75 ']) assert.ok(lieuValide(ok), ok)
for (const ko of ['', '3', '2C', '3300', '330000', 'Bordeaux']) assert.ok(!lieuValide(ko), ko)

const liste = [{ nom: 'Écureuil SA', ville: 'Pau', activite: 'Édition' }, { nom: 'Zed', ville: 'Lyon', activite: '' }]
assert.deepEqual(filtrerEntreprises(liste, 'ecureuil'), [liste[0]])
assert.equal(filtrerEntreprises(liste, '').length, 2)

console.log('entreprises.check.js : ok')
