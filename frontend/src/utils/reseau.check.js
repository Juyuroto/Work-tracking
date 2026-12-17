import assert from 'node:assert/strict'
import { ajouterJours, aRecontacter, lienMailMessage, memeEntreprise } from './reseau.js'

assert.ok(memeEntreprise('Acme SAS', 'ACME'))
assert.ok(memeEntreprise('Société Générale', 'societe generale'))
assert.ok(memeEntreprise('Thales', 'Thales Alenia Space'))
assert.ok(memeEntreprise('L’Oréal', 'L Oreal'))
assert.ok(!memeEntreprise('SAP', 'Sapeur'))
assert.ok(!memeEntreprise('Sa', 'Sa'))
assert.ok(!memeEntreprise('', ''))
assert.ok(!memeEntreprise('Acme', 'Beta'))

assert.equal(ajouterJours('2026-12-28', 7), '2027-01-04')
assert.equal(ajouterJours('2028-02-26', 3), '2028-02-29')

const liste = [{ id: 1, relance_le: '2026-12-20' }, { id: 2, relance_le: '2026-12-10' }, { id: 3, relance_le: null }, { id: 4 }]
assert.deepEqual(aRecontacter(liste, '2026-12-17').map((c) => c.id), [2])
assert.deepEqual(aRecontacter(liste, '2026-12-20').map((c) => c.id), [2, 1])

assert.equal(lienMailMessage('a@b.fr', 'Salut & co', 'l1\nl2'), 'mailto:a@b.fr?subject=Salut%20%26%20co&body=l1%0D%0Al2')
