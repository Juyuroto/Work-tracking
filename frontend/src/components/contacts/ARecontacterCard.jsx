import Button from '../Button'
import Card from '../Card'
import { dateRelative } from '../../utils/format'
import '../../styles/ARecontacterCard.css'

export default function ARecontacterCard({ contacts, onEcrire, onFait, onPlusTard }) {
  if (!contacts.length) return null
  return (
    <Card className="a-recontacter" aria-labelledby="a-recontacter-titre">
      <h2 id="a-recontacter-titre" className="a-recontacter__titre">
        À recontacter
      </h2>
      <ul className="liste-reset a-recontacter__liste">
        {contacts.map((c) => (
          <li key={c.id} className="a-recontacter__item">
            <p className="a-recontacter__nom">
              {c.nom}
              {c.entreprise && <span className="texte-secondaire"> · {c.entreprise}</span>}
            </p>
            <p className="texte-secondaire">Prévu {dateRelative(c.relance_le)}</p>
            <div className="a-recontacter__actions">
              <Button small onClick={() => onEcrire(c)} aria-label={`Écrire à ${c.nom}`}>
                Écrire
              </Button>
              <Button small variant="secondary" onClick={() => onFait(c)} aria-label={`C’est fait pour ${c.nom}`}>
                C’est fait
              </Button>
              <Button small variant="tertiary" onClick={() => onPlusTard(c)} aria-label={`Rappeler ${c.nom} plus tard`}>
                Plus tard
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
