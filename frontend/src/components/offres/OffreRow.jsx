import Avatar from '../Avatar'
import Button from '../Button'
import Icon from '../Icon'
import { dateRelative, libelleTeletravail, libelleType } from '../../utils/format'
import '../../styles/OffreRow.css'

export default function OffreRow({ offre, selectionnee, onSelect, onStatut }) {
  const details = [offre.lieu, libelleType(offre.type), offre.teletravail && libelleTeletravail(offre.teletravail)]
    .filter(Boolean)
    .join(' · ')
  const age = [dateRelative(offre.publiee_le || offre.trouvee_le), offre.source].filter(Boolean).join(' · ')
  const rapide = offre.statut === 'nouvelle' || offre.statut === 'enregistree'

  return (
    <li className="offre-row">
      <button
        type="button"
        className="offre-row__select"
        aria-current={selectionnee ? 'true' : undefined}
        onClick={onSelect}
      >
        <Avatar nom={offre.entreprise} forme="carre" />
        <span className="offre-row__texte">
          <span className="offre-row__titre">
            {offre.titre}
            {offre.note && (
              <span className="offre-row__note badge badge--accent">
                <Icon name="etoile" size="sm" />
                <span aria-hidden="true">{offre.note}/5</span>
                <span className="visually-hidden">Correspond à ton profil : {offre.note} sur 5</span>
              </span>
            )}
          </span>
          <span className="offre-row__ligne">{offre.entreprise}</span>
          <span className="offre-row__ligne texte-secondaire">{details}</span>
          <span className="offre-row__ligne offre-row__age texte-secondaire">
            {offre.statut === 'nouvelle' && <span className="badge badge--succes">Nouvelle</span>}
            {offre.spontanee && <span className="badge">Spontanée</span>}
            {offre.expiree && <span className="badge badge--alerte">Expirée</span>}
            {age}
          </span>
        </span>
      </button>
      {rapide && (
        <div className="offre-row__actions">
          <Button
            variant="tertiary"
            small
            icon="signet"
            aria-label={offre.statut === 'enregistree' ? `Retirer des enregistrées : ${offre.titre}` : `Enregistrer : ${offre.titre}`}
            aria-pressed={offre.statut === 'enregistree'}
            onClick={() => onStatut(offre.statut === 'enregistree' ? 'nouvelle' : 'enregistree')}
          />
          <Button
            variant="tertiary"
            small
            icon="croix"
            aria-label={`Écarter : ${offre.titre}`}
            onClick={() => onStatut('ecartee')}
          />
        </div>
      )}
    </li>
  )
}
