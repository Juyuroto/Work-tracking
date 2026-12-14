import assert from 'node:assert/strict'
import { appliquer } from './modeles.js'

assert.equal(
  appliquer('{Type} chez {entreprise} : {poste} ({de_type}), {nom}'),
  'Stage chez Cdiscount : Technicien réseau (de stage), Camille Martin',
)
assert.equal(appliquer('Bonjour {inconnu}'), 'Bonjour {inconnu}')
assert.equal(appliquer(undefined), '')
