import assert from 'node:assert/strict'
import { ecrireTri, lireTri, trierOffres } from './offres.js'

const offres = [
  { id: 'a', note: null, trouvee_le: '2026-01-09' },
  { id: 'b', note: 3, trouvee_le: '2026-01-01' },
  { id: 'c', note: 5, trouvee_le: '2026-01-02', expiree: true },
  { id: 'd', note: 3, publiee_le: '2026-01-05', trouvee_le: '2026-01-01' },
]
const ids = (liste) => liste.map((o) => o.id).join('')

assert.equal(ids(trierOffres(offres, 'date')), 'adcb')
assert.equal(ids(trierOffres(offres, 'correspondance')), 'cdba')
assert.equal(ids(trierOffres(offres, 'correspondance', true)), 'dba')

const cassé = {
  getItem: () => {
    throw new Error('indisponible')
  },
  setItem: () => {
    throw new Error('indisponible')
  },
}
assert.equal(lireTri(cassé), 'date')
ecrireTri('correspondance', cassé)
const memoire = new Map()
const stockage = { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v) }
ecrireTri('correspondance', stockage)
assert.equal(lireTri(stockage), 'correspondance')
