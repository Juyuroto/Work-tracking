import assert from 'node:assert/strict'
import { appliquer, remplirOffre } from './modeles.js'

assert.equal(
  appliquer('{Type} chez {entreprise} : {poste} ({de_type}), {nom}'),
  'Stage chez Cdiscount : Technicien réseau (de stage), Camille Martin',
)
assert.equal(appliquer('Bonjour {inconnu}'), 'Bonjour {inconnu}')
assert.equal(appliquer(undefined), '')

const offreStage = { type: 'stage', titre: 'Stage – Technicien réseau', entreprise: 'Acme' }
assert.equal(remplirOffre('Candidature – {Type} – {poste}', offreStage, 'Camille'), 'Candidature – Stage – Technicien réseau')
assert.equal(remplirOffre('Candidature – {Type} – {poste}', { ...offreStage, titre: 'Technicien réseau' }, 'Camille'), 'Candidature – Stage – Technicien réseau')
assert.equal(remplirOffre('Candidature – {Type} – {poste}', { ...offreStage, type: 'alternance', titre: 'Alternance développeur' }, 'Camille'), 'Candidature – Alternance développeur')
