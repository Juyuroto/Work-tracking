import { useState } from 'react'
import Icon from './Icon'
import '../styles/BoutonAnnuler.css'

export default function BoutonAnnuler({ label, action, onErreur }) {
  const [enCours, setEnCours] = useState(false)
  const texte = enCours ? 'Annulation…' : label

  const cliquer = async () => {
    setEnCours(true)
    onErreur?.('')
    try {
      await action()
    } catch (e) {
      onErreur?.(e.message || "Impossible d'annuler.")
    } finally {
      setEnCours(false)
    }
  }

  return (
    <button
      type="button"
      className="bouton-annuler"
      aria-label={texte}
      title={texte}
      aria-busy={enCours}
      disabled={enCours}
      onClick={cliquer}
    >
      {enCours ? <span className="bouton-annuler__attente" aria-hidden="true" /> : <Icon name="croix" size="sm" />}
    </button>
  )
}
