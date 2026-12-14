import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../services/api'

const CONFIRMATION_MS = 3000

const extraire = (objet, cles) => Object.fromEntries(cles.map((cle) => [cle, objet[cle]]))

export default function useParametres() {
  const [parametres, setParametres] = useState(null)
  const [erreur, setErreur] = useState('')
  const [etats, setEtats] = useState({})
  const file = useRef(Promise.resolve())
  const minuteurs = useRef({})

  const charger = useCallback(async (signal) => {
    try {
      setParametres(await api.fetchParametres(signal))
      setErreur('')
    } catch (e) {
      if (e.name !== 'AbortError') setErreur(e.message)
    }
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    charger(controle.signal)
    return () => controle.abort()
  }, [charger])

  useEffect(() => () => Object.values(minuteurs.current).forEach(clearTimeout), [])

  const marquer = useCallback((section, etat) => {
    clearTimeout(minuteurs.current[section])
    setEtats((courant) => ({ ...courant, [section]: etat }))
    if (etat.ok) {
      minuteurs.current[section] = setTimeout(() => setEtats((courant) => ({ ...courant, [section]: null })), CONFIRMATION_MS)
    }
  }, [])

  const sauver = useCallback(
    (section, partiel, { local = false } = {}) => {
      if (!local) setParametres((courant) => ({ ...courant, ...partiel }))
      const envoi = file.current.then(() => api.saveParametres(partiel))
      file.current = envoi.catch(() => {})
      return envoi.then(
        (complet) => {
          setParametres((courant) => ({
            ...courant,
            ...extraire(complet, Object.keys(partiel)),
            defauts: complet.defauts,
          }))
          marquer(section, { ok: true })
          return complet
        },
        (e) => {
          if (!local) marquer(section, { message: e.message })
          charger()
          throw e
        },
      )
    },
    [charger, marquer],
  )

  return { parametres, erreur, etats, charger, sauver }
}
