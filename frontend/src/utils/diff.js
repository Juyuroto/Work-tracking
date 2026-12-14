const MAX_CELLULES = 6_000_000

const jetons = (texte) => texte.match(/\s*\S+\s*/g) ?? []

const compterMots = (texte) => texte.split(/\s+/).filter(Boolean).length

function aligner(a, b, ids, ajoutsDabord) {
  const n = a.length
  const m = b.length
  const largeur = m + 1
  const table = new Uint16Array((n + 1) * largeur)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * largeur + j] =
        ids.a[i] === ids.b[j]
          ? table[(i + 1) * largeur + j + 1] + 1
          : Math.max(table[(i + 1) * largeur + j], table[i * largeur + j + 1])
    }
  }
  const ops = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (ids.a[i] === ids.b[j]) {
      ops.push({ type: 'egal', texte: b[j] })
      i++
      j++
    } else if (table[(i + 1) * largeur + j] > table[i * largeur + j + 1] || (!ajoutsDabord && table[(i + 1) * largeur + j] === table[i * largeur + j + 1])) {
      ops.push({ type: 'retrait', texte: a[i++] })
    } else {
      ops.push({ type: 'ajout', texte: b[j++] })
    }
  }
  while (i < n) ops.push({ type: 'retrait', texte: a[i++] })
  while (j < m) ops.push({ type: 'ajout', texte: b[j++] })
  return ops
}

function identifier(a, b) {
  const index = new Map()
  const id = (t) => {
    const cle = t.trim()
    if (!index.has(cle)) index.set(cle, index.size)
    return index.get(cle)
  }
  return { a: Int32Array.from(a, id), b: Int32Array.from(b, id) }
}

export function diffMots(modele = '', texte = '', { enCours = false } = {}) {
  const a = jetons(modele)
  const b = jetons(texte)
  const ids = identifier(a, b)

  let debut = 0
  while (debut < a.length && debut < b.length && ids.a[debut] === ids.b[debut]) debut++
  let fin = 0
  if (!enCours) {
    while (
      fin < a.length - debut &&
      fin < b.length - debut &&
      ids.a[a.length - 1 - fin] === ids.b[b.length - 1 - fin]
    ) fin++
  }

  const midA = a.slice(debut, a.length - fin)
  const midB = b.slice(debut, b.length - fin)
  const milieu =
    midA.length * midB.length > MAX_CELLULES
      ? [
          ...midA.map((t) => ({ type: 'retrait', texte: t })),
          ...midB.map((t) => ({ type: 'ajout', texte: t })),
        ]
      : aligner(midA, midB, {
          a: ids.a.subarray(debut, a.length - fin),
          b: ids.b.subarray(debut, b.length - fin),
        }, enCours)

  const ops = [
    ...b.slice(0, debut).map((t) => ({ type: 'egal', texte: t })),
    ...milieu,
    ...b.slice(b.length - fin).map((t) => ({ type: 'egal', texte: t })),
  ]

  if (enCours) {
    for (let k = ops.length - 1; k >= 0 && ops[k].type === 'retrait'; k--) ops[k].type = 'a_venir'
  }

  const segments = []
  for (const op of ops) {
    const dernier = segments[segments.length - 1]
    if (dernier && dernier.type === op.type) dernier.texte += op.texte
    else segments.push({ ...op })
  }
  return segments
}

export function statsDiff(segments, modele = '') {
  const mots = (type) =>
    segments.filter((s) => s.type === type).reduce((total, s) => total + compterMots(s.texte), 0)
  const base = compterMots(modele)
  return {
    ajoutes: mots('ajout'),
    retires: mots('retrait'),
    conserve: base ? Math.round((100 * mots('egal')) / base) : 0,
  }
}
