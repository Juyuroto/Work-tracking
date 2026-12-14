import { useId, useRef, useState } from 'react'
import { trouverOption } from '../utils/infosCandidat'
import '../styles/Field.css'
import '../styles/ChoixSegmente.css'

export default function ChoixSegmente({ label, options, valeur, onChange, hint, className = '' }) {
  const id = useId()
  const boutons = useRef([])
  const [local, setLocal] = useState(valeur)
  const [precedente, setPrecedente] = useState(valeur)
  if (valeur !== precedente) {
    setPrecedente(valeur)
    setLocal(valeur)
  }
  const choisie = trouverOption(local, options)
  const inconnue = local && !choisie ? local : ''
  const rangChoisi = options.indexOf(choisie)
  const describedBy = [hint && `${id}-aide`, inconnue && `${id}-actuelle`].filter(Boolean).join(' ') || undefined

  const choisir = (option) => {
    setLocal(option)
    onChange(option)
  }

  const basculer = (option) => choisir(option === choisie ? '' : option)

  const deplacer = (e, rang) => {
    const pas = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!pas) return
    e.preventDefault()
    const suivant = (rang + pas + options.length) % options.length
    boutons.current[suivant].focus()
    choisir(options[suivant])
  }

  return (
    <div className={`field ${className}`.trim()}>
      <span id={`${id}-label`} className="field__label">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy} className="choix">
        {options.map((option, rang) => (
          <button
            key={option}
            ref={(noeud) => (boutons.current[rang] = noeud)}
            type="button"
            role="radio"
            aria-checked={option === choisie}
            tabIndex={option === choisie || (rangChoisi < 0 && rang === 0) ? 0 : -1}
            className="choix__option"
            onClick={() => basculer(option)}
            onKeyDown={(e) => deplacer(e, rang)}
          >
            {option}
          </button>
        ))}
      </div>
      {hint && (
        <p id={`${id}-aide`} className="field__hint">
          {hint}
        </p>
      )}
      {inconnue && (
        <p id={`${id}-actuelle`} className="field__hint choix__actuelle">
          Valeur actuelle : <strong>{inconnue}</strong>. Choisis une option pour la remplacer.
        </p>
      )}
    </div>
  )
}
