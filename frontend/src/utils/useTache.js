import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

const INTERVALLE_MS = 3000
const ACTIFS = ['demandee', 'en_cours']

export const estActive = (tache) => ACTIFS.includes(tache?.statut)

export default function useTache(type, cible = '', onFini) {
  const [tache, setTache] = useState(null)
  const [erreur, setErreur] = useState('')
  const etaitActive = useRef(false)
  const rappel = useRef(onFini)

  useEffect(() => {
    rappel.current = onFini
  })

  const mettreAJour = useCallback((suivante) => {
    setTache(suivante)
    const active = estActive(suivante)
    if (etaitActive.current && !active && suivante) rappel.current?.(suivante)
    etaitActive.current = active
  }, [])

  const charger = useCallback(
    async (signal) => {
      try {
        const filtre = cible ? { type, cible } : { type }
        const [derniere] = await api.fetchTaches(filtre, signal)
        mettreAJour(derniere ?? null)
      } catch (e) {
        if (e.name !== 'AbortError') setErreur(e.message)
      }
    },
    [type, cible, mettreAJour],
  )

  useEffect(() => {
    const controle = new AbortController()
    etaitActive.current = false
    setTache(null)
    setErreur('')
    charger(controle.signal)
    return () => controle.abort()
  }, [charger])

  const active = estActive(tache)

  useEffect(() => {
    if (!active) return undefined
    const controle = new AbortController()
    const minuteur = setInterval(() => {
      if (!document.hidden) charger(controle.signal)
    }, INTERVALLE_MS)
    return () => {
      clearInterval(minuteur)
      controle.abort()
    }
  }, [active, charger])

  const lancer = useCallback(
    async (fonctionApi) => {
      setErreur('')
      try {
        const lancee = await fonctionApi()
        mettreAJour(lancee)
        return lancee
      } catch (e) {
        setErreur(e.message)
        if (e.status === 409) charger()
        return null
      }
    },
    [charger, mettreAJour],
  )

  const annuler = useCallback(async () => {
    if (!tache) return
    setErreur('')
    try {
      mettreAJour(await api.annulerTache(tache.id))
    } catch (e) {
      setErreur(e.message)
      charger()
    }
  }, [tache, charger, mettreAJour])

  return { tache, active, erreur: erreur || (tache?.statut === 'erreur' ? tache.erreur : ''), lancer, annuler, recharger: charger }
}
