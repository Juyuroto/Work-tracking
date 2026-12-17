import assert from 'node:assert/strict'
import { dureeDepuis, libelleDate } from './format.js'

const maintenant = Date.parse('2026-01-10T12:00:00Z')
const il = (ms) => new Date(maintenant - ms).toISOString()

assert.equal(dureeDepuis(il(30_000), maintenant), 'moins d’1 min')
assert.equal(dureeDepuis(il(5 * 60_000), maintenant), '5 min')
assert.equal(dureeDepuis(il(2 * 3_600_000), maintenant), '2 h')
assert.equal(dureeDepuis(il(3 * 86_400_000), maintenant), '3 j')
assert.equal(dureeDepuis('nimporte', maintenant), '')

assert.equal(libelleDate({ etape: 'brouillon', brouillon_maj_le: il(2 * 3_600_000) }, maintenant), 'brouillon modifié il y a 2 h')
assert.equal(libelleDate({ etape: 'brouillon', brouillon_maj_le: null }, maintenant), 'lettre prête')
assert.equal(
  libelleDate({ etape: 'envoyee', dernier_envoi_le: il(3 * 86_400_000), envoyee_a: 'x@y.fr' }, maintenant),
  'envoyée il y a 3 j à x@y.fr',
)
assert.equal(libelleDate({ etape: 'a_relancer', relance_le: il(2 * 86_400_000) }, maintenant), 'à relancer depuis 2 j')

import { ceQuiMarche, dateCourte, lienSur } from './suivi.js'
import { colonneDe } from '../components/suivi/colonnes.js'

assert.deepEqual(ceQuiMarche({ total_envoyees: 4, par_canal: [{ cle: 'mail', envoyees: 4, reponses: 1 }] }), [])
assert.deepEqual(
  ceQuiMarche({
    total_envoyees: 10,
    par_canal: [
      { cle: 'mail', envoyees: 8, reponses: 2 },
      { cle: 'formulaire', envoyees: 2, reponses: 0 },
    ],
    par_origine: [{ cle: 'spontanee', envoyees: 1, reponses: 1 }],
    par_source: [{ source: 'Site A', envoyees: 4, reponses: 2 }],
  }),
  ['Site A : 2 réponses sur 4', 'Mail : 2 réponses sur 8', 'Formulaire : 0 réponse sur 2'],
)
assert.match(dateCourte('2026-01-12'), /12 janv/)
assert.equal(lienSur('javascript:alert(1)'), '')
assert.equal(lienSur('https://exemple.fr/x'), 'https://exemple.fr/x')
assert.equal(colonneDe('entretien').cle, 'entretiens')
assert.equal(colonneDe('terminee').cle, 'terminees')
