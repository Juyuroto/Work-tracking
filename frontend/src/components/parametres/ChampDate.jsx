import Field from '../Field'
import useChampDiffere from './useChampDiffere'

export default function ChampDate({ label, hint, valeur, onSave }) {
  const [texte, changer] = useChampDiffere(valeur, onSave)
  return <Field label={label} hint={hint} type="date" value={texte} onChange={(e) => changer(e.target.value)} />
}
