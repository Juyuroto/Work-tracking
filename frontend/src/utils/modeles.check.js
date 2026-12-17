import assert from 'node:assert/strict'
import { MODELE_SPONTANEE_CORPS, MODELE_SPONTANEE_OBJET, appliquer, remplirOffre } from './modeles.js'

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

const spontanee = { type: 'stage', titre: 'Stage réseau', entreprise: 'Acme', spontanee: true }
assert.equal(remplirOffre(MODELE_SPONTANEE_OBJET, spontanee, 'Camille'), 'Candidature spontanée – Stage')
const corpsSpontane = remplirOffre(MODELE_SPONTANEE_CORPS, { ...spontanee, type: 'alternance' }, 'Camille')
assert.ok(corpsSpontane.includes("recherche d'alternance") && corpsSpontane.includes('au sein de Acme') && corpsSpontane.endsWith('Camille'))
assert.ok(!corpsSpontane.includes('poste'))
