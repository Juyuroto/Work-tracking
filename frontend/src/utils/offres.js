const CLE_TRI = 'offres-tri'

const dateOffre = (offre) => offre.publiee_le || offre.trouvee_le || ''

export function trierOffres(offres, tri, masquerExpirees = false) {
  const gardees = masquerExpirees ? offres.filter((o) => !o.expiree) : [...offres]
  return gardees.sort((a, b) => {
    if (tri === 'correspondance') {
      const ecart = (b.note ?? 0) - (a.note ?? 0)
      if (ecart) return ecart
    }
    return dateOffre(b).localeCompare(dateOffre(a))
  })
}

export function lireTri(stockage = globalThis.localStorage) {
  try {
    return stockage.getItem(CLE_TRI) === 'correspondance' ? 'correspondance' : 'date'
  } catch {
    return 'date'
  }
}

export function ecrireTri(tri, stockage = globalThis.localStorage) {
  try {
    stockage.setItem(CLE_TRI, tri)
  } catch {
    return
  }
}
