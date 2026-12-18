import assert from 'node:assert/strict'
import {
  chiffres,
  compterSignificatifs,
  ecrireDisponibilite,
  ecrireDuree,
  ecrirePretentions,
  formaterTelephone,
  dateValide,
  lireCodePostal,
  lireDisponibilite,
  lireDuree,
  lirePretentions,
  lireTelephone,
  normaliserDuree,
  normaliserPretentions,
  positionCurseur,
  trouverOption,
  OPTIONS_HANDICAP,
  OPTIONS_NIVEAU_ETUDES,
  OPTIONS_PERMIS,
} from './infosCandidat.js'

const frappe = (touches) => [...touches].reduce((texte, touche) => formaterTelephone(texte + touche), '')

assert.equal(frappe('0612345678'), '06 12 34 56 78')
assert.equal(frappe('061'), '06 1')
assert.equal(frappe('06123'), '06 12 3')
assert.equal(frappe('061234567890'), '06 12 34 56 78')
assert.equal(formaterTelephone('06.12-34 56a78'), '06 12 34 56 78')
assert.equal(formaterTelephone(''), '')
assert.equal(formaterTelephone(undefined), '')
assert.equal(formaterTelephone('06 12 3'), '06 12 3')

let texte = '06 12 34 56 78'
const effacements = []
while (texte) {
  texte = formaterTelephone(texte.slice(0, -1))
  effacements.push(texte)
}
assert.deepEqual(effacements.slice(0, 3), ['06 12 34 56 7', '06 12 34 56', '06 12 34 5'])
assert.equal(effacements.at(-2), '0')

assert.equal(frappe('+33612345678'), '+33 6 12 34 56 78')
assert.equal(frappe('+'), '+')
assert.equal(frappe('+3'), '+3')
assert.equal(frappe('+336'), '+33 6')
assert.equal(frappe('+3361'), '+33 6 1')
assert.equal(frappe('+336123456789999'), '+33 6 12 34 56 78')
assert.equal(formaterTelephone('  +33 6 12'), '+33 6 12')
assert.equal(formaterTelephone('06+12'), '06 12')

assert.equal(compterSignificatifs('06 1'), 3)
assert.equal(compterSignificatifs('+33 6'), 4)
assert.equal(positionCurseur('06 12 34', 2), 2)
assert.equal(positionCurseur('06 12 34', 3), 4)
assert.equal(positionCurseur('06 12 34', 0), 0)
assert.equal(positionCurseur('06 12', 99), 5)
const brut = '06 1x2 34'
const avant = brut.slice(0, brut.indexOf('x') + 1)
assert.equal(positionCurseur(formaterTelephone(brut), compterSignificatifs(avant)), 4)

assert.equal(chiffres('F-75 001x', 5), '75001')
assert.equal(chiffres(undefined, 5), '')

assert.deepEqual(lireDisponibilite('Disponible'), { option: 'Disponible', date: '', inconnue: '' })
assert.deepEqual(lireDisponibilite('non disponible'), { option: 'Non disponible', date: '', inconnue: '' })
assert.deepEqual(lireDisponibilite('Disponible à partir du 5 janvier 2027'), { option: 'Disponible', date: '2027-01-05', inconnue: '' })
assert.deepEqual(lireDisponibilite('Disponible à partir du 31 décembre 2026'), { option: 'Disponible', date: '2026-12-31', inconnue: '' })
assert.deepEqual(lireDisponibilite(''), { option: '', date: '', inconnue: '' })
assert.deepEqual(lireDisponibilite('Immédiatement'), { option: '', date: '', inconnue: 'Immédiatement' })
assert.equal(lireDisponibilite('Disponible à partir du 31 février 2027').inconnue, 'Disponible à partir du 31 février 2027')
assert.equal(lireDisponibilite('Disponible à partir de septembre').inconnue, 'Disponible à partir de septembre')
assert.equal(ecrireDisponibilite('Disponible'), 'Disponible')
assert.equal(ecrireDisponibilite('Disponible', '2027-01-05'), 'Disponible à partir du 5 janvier 2027')
assert.equal(ecrireDisponibilite('Disponible', ''), 'Disponible')
assert.equal(ecrireDisponibilite('Disponible', 'n’importe quoi'), 'Disponible')
assert.equal(ecrireDisponibilite('Non disponible', '2027-01-05'), 'Non disponible')
assert.equal(ecrireDisponibilite('', '2027-01-05'), '')
for (const chaine of ['Disponible', 'Non disponible', 'Disponible à partir du 5 janvier 2027', 'Disponible à partir du 12 août 2026']) {
  const { option, date } = lireDisponibilite(chaine)
  assert.equal(ecrireDisponibilite(option, date), chaine)
}

assert.deepEqual(lireDuree('6 mois'), { valeur: '6', inconnue: '' })
assert.deepEqual(lireDuree('36 mois'), { valeur: '36', inconnue: '' })
assert.deepEqual(lireDuree(''), { valeur: '', inconnue: '' })
assert.deepEqual(lireDuree('6 à 12 mois'), { valeur: '', inconnue: '6 à 12 mois' })
assert.deepEqual(lireDuree('40 mois'), { valeur: '', inconnue: '40 mois' })
assert.deepEqual(lireDuree('0 mois'), { valeur: '', inconnue: '0 mois' })
assert.equal(ecrireDuree('6'), '6 mois')
assert.equal(ecrireDuree(''), '')
assert.equal(normaliserDuree('abc'), '')
assert.equal(normaliserDuree('0'), '')
assert.equal(normaliserDuree('07'), '7')
assert.equal(normaliserDuree('99'), '36')
assert.equal(normaliserDuree('123'), '12')
assert.equal(ecrireDuree(lireDuree('12 mois').valeur), '12 mois')

assert.deepEqual(lirePretentions('1 200 € brut / mois'), { valeur: '1200', inconnue: '' })
assert.deepEqual(lirePretentions('800 € brut / mois'), { valeur: '800', inconnue: '' })
assert.deepEqual(lirePretentions('35 000 € brut / mois'), { valeur: '35000', inconnue: '' })
assert.deepEqual(lirePretentions(''), { valeur: '', inconnue: '' })
assert.deepEqual(lirePretentions('35k€ par an'), { valeur: '', inconnue: '35k€ par an' })
assert.equal(ecrirePretentions('1200'), '1 200 € brut / mois')
assert.equal(ecrirePretentions('800'), '800 € brut / mois')
assert.equal(ecrirePretentions('123456'), '123 456 € brut / mois')
assert.equal(ecrirePretentions(''), '')
assert.equal(normaliserPretentions('1 2a00'), '1200')
assert.equal(normaliserPretentions('0'), '')
assert.equal(normaliserPretentions('12345678'), '123456')
for (const chaine of ['1 200 € brut / mois', '800 € brut / mois', '123 456 € brut / mois']) {
  assert.equal(ecrirePretentions(lirePretentions(chaine).valeur), chaine)
}

assert.equal(trouverOption('permis b', OPTIONS_PERMIS), 'Permis B')
assert.equal(trouverOption(' Permis B et véhicule ', OPTIONS_PERMIS), 'Permis B et véhicule')
assert.equal(trouverOption('Permis A', OPTIONS_PERMIS), '')
assert.equal(trouverOption('', OPTIONS_PERMIS), '')
assert.equal(trouverOption(undefined, OPTIONS_PERMIS), '')

assert.equal(dateValide('2027-01-05'), true)
assert.equal(dateValide(''), false)
assert.equal(dateValide('2027-01-'), false)
assert.equal(dateValide('20277-01-05'), false)
assert.equal(dateValide('2027-02-31'), false)

assert.equal(formaterTelephone('(+33) 6 12'), '+33 6 12')
assert.deepEqual(lireTelephone('(+33) 6 12 34 56 78'), { valeur: '', inconnue: '(+33) 6 12 34 56 78' })
assert.deepEqual(lireTelephone('06 12 34 56 78'), { valeur: '06 12 34 56 78', inconnue: '' })
assert.deepEqual(lireTelephone('+33 6 12 34 56 78'), { valeur: '+33 6 12 34 56 78', inconnue: '' })
assert.deepEqual(lireTelephone('06.12.34.56.78'), { valeur: '', inconnue: '06.12.34.56.78' })
assert.deepEqual(lireTelephone(''), { valeur: '', inconnue: '' })

assert.deepEqual(lireCodePostal('75001'), { valeur: '75001', inconnue: '' })
assert.deepEqual(lireCodePostal(''), { valeur: '', inconnue: '' })
assert.deepEqual(lireCodePostal('F-75001'), { valeur: '', inconnue: 'F-75001' })
assert.deepEqual(lireCodePostal('75 001'), { valeur: '', inconnue: '75 001' })

assert.deepEqual(lirePretentions('1\u202F200 € brut\u00A0/ mois'), { valeur: '1200', inconnue: '' })
assert.deepEqual(lireDuree('6\u00A0mois'), { valeur: '6', inconnue: '' })
assert.deepEqual(lireDisponibilite('Disponible\u00A0à partir du 5\u202Fjanvier 2027'), { option: 'Disponible', date: '2027-01-05', inconnue: '' })
assert.equal(ecrirePretentions('1200'), '1 200 € brut / mois')

assert.equal(trouverOption('bac+5', OPTIONS_NIVEAU_ETUDES), 'Bac+5')
assert.equal(trouverOption('je préfère ne pas répondre', OPTIONS_HANDICAP), 'Je préfère ne pas répondre')
assert.equal(trouverOption('Bac+7', OPTIONS_NIVEAU_ETUDES), '')
