import { useId, useRef } from 'react'
import Button from '../Button'
import Field from '../Field'
import { REPERES, appliquer } from '../../utils/modeles'
import useChampDiffere from './useChampDiffere'
import '../../styles/ModeleMail.css'

export default function ModeleMail({ label, valeur, defaut, ligneUnique = false, onSave }) {
  const apercuId = useId()
  const champ = useRef(null)
  const [texte, changer] = useChampDiffere(valeur, onSave)

  const inserer = (repere) => {
    const zone = champ.current
    const debut = zone.selectionStart ?? texte.length
    const fin = zone.selectionEnd ?? debut
    const jeton = `{${repere}}`
    changer(texte.slice(0, debut) + jeton + texte.slice(fin))
    requestAnimationFrame(() => {
      zone.focus()
      zone.setSelectionRange(debut + jeton.length, debut + jeton.length)
    })
  }

  return (
    <div className="modele-mail">
      <Field
        ref={champ}
        as={ligneUnique ? 'input' : 'textarea'}
        label={label}
        rows={ligneUnique ? undefined : 6}
        value={texte}
        aria-describedby={apercuId}
        onChange={(e) => changer(e.target.value)}
      />
      <div className="modele-mail__reperes" role="group" aria-label={`Insérer un repère dans ${label}`}>
        {REPERES.map((repere) => (
          <button key={repere} type="button" aria-label={`Insérer le repère ${repere}`} className="modele-mail__repere" onClick={() => inserer(repere)}>
            {`{${repere}}`}
          </button>
        ))}
      </div>
      <div className="modele-mail__apercu">
        <p className="modele-mail__apercu-titre">Aperçu</p>
        <p id={apercuId} className="modele-mail__apercu-texte">
          {appliquer(texte)}
        </p>
      </div>
      <Button variant="tertiary" small onClick={() => changer(defaut, { immediat: true })}>
        Rétablir le modèle par défaut
      </Button>
    </div>
  )
}
