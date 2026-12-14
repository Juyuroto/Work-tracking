import Field from '../Field'
import useChampDiffere from './useChampDiffere'

export default function ChampNombre({ label, hint, valeur, min, max, onSave, ...props }) {
  const [texte, changer] = useChampDiffere(String(valeur), (v) => {
    const nombre = Number(v)
    if (v !== '' && Number.isInteger(nombre) && nombre >= min && nombre <= max) onSave(nombre)
  })
  const nombre = Number(texte)
  const invalide = texte === '' || !Number.isInteger(nombre) || nombre < min || nombre > max

  return (
    <Field
      label={label}
      hint={hint}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={texte}
      error={invalide ? `Entre un nombre entier entre ${min} et ${max}.` : undefined}
      onChange={(e) => changer(e.target.value)}
      {...props}
    />
  )
}
