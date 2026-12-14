import assert from 'node:assert/strict'
import { diffMots, statsDiff } from './diff.js'

const types = (segs) => segs.map((s) => s.type)
const nouveau = (segs) => segs.filter((s) => s.type === 'egal' || s.type === 'ajout').map((s) => s.texte).join('')

assert.deepEqual(diffMots('un deux trois', 'un deux trois'), [{ type: 'egal', texte: 'un deux trois' }])

let segs = diffMots('Bonjour Madame', 'Bonjour chère Madame')
assert.deepEqual(types(segs), ['egal', 'ajout', 'egal'])
assert.equal(segs[1].texte.trim(), 'chère')

segs = diffMots('Je suis très motivé\npar ce poste', 'Je suis motivé\npar ce poste')
assert.deepEqual(types(segs), ['egal', 'retrait', 'egal'])
assert.equal(segs[1].texte.trim(), 'très')
assert.equal(nouveau(segs), 'Je suis motivé\npar ce poste')

segs = diffMots('Cher client A merci', 'Cher client B merci')
assert.deepEqual(types(segs), ['egal', 'retrait', 'ajout', 'egal'])

segs = diffMots('Bonjour à tous. Je postule. Cordialement', 'Bonjour à tous. Je cand', { enCours: true })
assert.deepEqual(types(segs), ['egal', 'ajout', 'a_venir'])
assert.equal(segs[1].texte.trim(), 'cand')
assert.ok(segs[2].texte.includes('Cordialement'))

segs = diffMots('Bonjour à tous', '', { enCours: true })
assert.deepEqual(segs, [{ type: 'a_venir', texte: 'Bonjour à tous' }])

segs = diffMots('Bonjour à tous', 'Bonjour à tous')
assert.ok(!types(segs).includes('a_venir'))

const stats = statsDiff(diffMots('un deux trois quatre', 'un deux cinq six sept'), 'un deux trois quatre')
assert.deepEqual(stats, { ajoutes: 3, retires: 2, conserve: 50 })
assert.deepEqual(statsDiff([], ''), { ajoutes: 0, retires: 0, conserve: 0 })

const mots = (n, graine) => Array.from({ length: n }, (_, i) => `m${(i * graine) % 997}`).join(' ')
const a = mots(1500, 7)
const b = mots(1500, 11)
const debut = performance.now()
const gros = diffMots(a, b)
const duree = performance.now() - debut
assert.equal(nouveau(gros).trim(), b)
assert.ok(duree < 1000, `trop lent : ${duree} ms`)

const enorme = diffMots(mots(4000, 7), mots(4000, 13))
assert.equal(nouveau(enorme).trim(), mots(4000, 13))

console.log(`diff.check : ok (1500x1500 en ${Math.round(duree)} ms)`)
