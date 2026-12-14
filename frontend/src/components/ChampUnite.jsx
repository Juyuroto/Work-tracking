import { useId } from 'react'
import '../styles/Field.css'
import '../styles/ChampUnite.css'

export default function ChampUnite({ label, unite, value, onChange, inconnue, hint, className = '', ...props }) {
  const id = useId()
  const afficherInconnue = inconnue && value === ''
  const describedBy = [`${id}-unite`, hint && `${id}-aide`, afficherInconnue && `${id}-actuelle`].filter(Boolean).join(' ')

  return (
    <div className={`field ${className}`.trim()}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="champ-unite">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className="field__control champ-unite__saisie"
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
        <span id={`${id}-unite`} className="champ-unite__unite">
          {unite}
        </span>
      </div>
      {hint && (
        <p id={`${id}-aide`} className="field__hint">
          {hint}
        </p>
      )}
      {afficherInconnue && (
        <p id={`${id}-actuelle`} className="field__hint">
          Valeur actuelle : <strong>{inconnue}</strong>. Saisis un nombre pour la remplacer.
        </p>
      )}
    </div>
  )
}
