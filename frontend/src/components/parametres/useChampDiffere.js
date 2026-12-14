import { useEffect, useRef, useState } from 'react'

const DELAI_MS = 800

export default function useChampDiffere(initial, enregistrer) {
  const [valeur, setValeur] = useState(initial)
  const minuteur = useRef(null)
  const attente = useRef(null)
  const rappel = useRef(enregistrer)

  useEffect(() => {
    rappel.current = enregistrer
  })

  useEffect(
    () => () => {
      clearTimeout(minuteur.current)
      if (attente.current) rappel.current(attente.current.valeur)
    },
    [],
  )

  const changer = (suivante, { immediat = false } = {}) => {
    setValeur(suivante)
    clearTimeout(minuteur.current)
    if (immediat) {
      attente.current = null
      rappel.current(suivante)
      return
    }
    attente.current = { valeur: suivante }
    minuteur.current = setTimeout(() => {
      attente.current = null
      rappel.current(suivante)
    }, DELAI_MS)
  }

  return [valeur, changer]
}
