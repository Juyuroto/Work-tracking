import assert from 'node:assert/strict'
import { MODELE_SPONTANEE_CORPS, MODELE_SPONTANEE_OBJET, appliquer, remplirOffre, titrePropre } from './modeles.js'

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
assert.ok(corpsSpontane.includes("demande d'alternance chez Acme") && corpsSpontane.endsWith('Camille'))
assert.ok(!corpsSpontane.includes('poste'))

const propre = (titre) => titrePropre(titre)
assert.equal(propre('Stagiaire informatique et réseau (H/F)'), 'Stagiaire informatique et réseau')
assert.equal(propre('STAGE - Technicien réseau - F/H'), 'Technicien réseau')
assert.equal(propre('STAGE – Ingénieur QEMU – H/F'), 'Ingénieur QEMU')
assert.equal(propre('Stage dev'), 'Stage dev')
assert.equal(propre('Développeur H/F/X'), 'Développeur')
assert.equal(propre('H/F'), 'H/F')
assert.equal(propre('Chef de projet F / H'), 'Chef de projet')
assert.equal(propre('Admin SH/Forge [f/h]'), 'Admin SH/Forge')
assert.equal(propre('Ingénieur TCP/IP'), 'Ingénieur TCP/IP')
assert.equal(
  remplirOffre('{Type} – {poste}', { ...offreStage, titre: 'Stagiaire informatique et réseau (H/F)' }, 'Camille'),
  'Stagiaire informatique et réseau',
)
assert.equal(
  remplirOffre('{Type} – {poste}', { ...offreStage, type: 'alternance', titre: 'Alternante comptable' }, 'Camille'),
  'Alternante comptable',
)
assert.equal(propre('Ingénieur DevOps, F/H'), 'Ingénieur DevOps')
assert.equal(propre('STAGE ingénieur DevOps F/H'), 'Stage ingénieur DevOps')
assert.equal(propre('ALTERNANCE développeur'), 'Alternance développeur')
assert.equal(propre('Technicien H/F - Bordeaux'), 'Technicien - Bordeaux')
assert.equal(
  remplirOffre('{Type} – {poste}', { ...offreStage, titre: 'Stages multiples H-F' }, 'Camille'),
  'Stage – Stages multiples H-F',
)
assert.equal(remplirOffre('{Type} – {poste}', { ...offreStage, titre: 'Stage dev' }, 'Camille'), 'Stage dev')
assert.equal(
  remplirOffre('{Type} – {poste}', { ...offreStage, type: 'alternance', titre: 'Alternant réseau' }, 'Camille'),
  'Alternant réseau',
)
assert.equal(propre('Stage, réseau'), 'Stage, réseau')
assert.equal(propre('Dev H/F/Z'), 'Dev H/F/Z')
assert.equal(propre('Dév [f/h/x] sénior'), 'Dév sénior')
