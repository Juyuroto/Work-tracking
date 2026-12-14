import Field from './Field'
import { trouverOption } from '../utils/infosCandidat'
import '../styles/ChampChoix.css'

export default function ChampChoix({ options, valeur, onChange, ...props }) {
  const choisie = trouverOption(valeur, options)
  const texte = String(valeur ?? '').trim()
  const inconnue = texte && !choisie ? texte : ''

  return (
    <Field as="select" className="champ-choix" value={choisie || inconnue} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">Choisir…</option>
      {inconnue && <option value={inconnue}>{inconnue} (valeur actuelle)</option>}
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </Field>
  )
}
