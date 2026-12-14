export const estUrlWeb = (valeur) => {
  try {
    const { protocol } = new URL(valeur)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

const FORMAT_EMAIL = /^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/

export const lienMail = (email) => (FORMAT_EMAIL.test(email ?? '') ? `mailto:${email}` : null)

export const lienTel = (telephone) => {
  const numero = (telephone ?? '').replace(/[^\d+]/g, '')
  return numero ? `tel:${numero}` : null
}
export const lienLinkedin = (url) => (url && estUrlWeb(url) ? url : null)
