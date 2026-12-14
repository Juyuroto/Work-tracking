import Field from './Field'
import { compterSignificatifs, formaterTelephone, positionCurseur } from '../utils/infosCandidat'

export default function ChampTelephone({ value, onChange, ...props }) {
  const saisir = (e) => {
    const champ = e.target
    const formate = formaterTelephone(champ.value)
    const position = positionCurseur(formate, compterSignificatifs(champ.value.slice(0, champ.selectionStart)))
    onChange(formate)
    queueMicrotask(() => {
      if (champ.isConnected && document.activeElement === champ) champ.setSelectionRange(position, position)
    })
  }

  return (
    <Field type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" value={value} onChange={saisir} {...props} />
  )
}
