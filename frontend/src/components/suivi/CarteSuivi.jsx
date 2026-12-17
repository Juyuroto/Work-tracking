import Avatar from '../Avatar'
import Button from '../Button'
import { libelleDate } from '../../utils/format'
import { dateEntretien } from '../../utils/suivi'
import '../../styles/SuiviCarte.css'
import { BADGES_FORMULAIRE, libelleAction } from './colonnes'

export default function CarteSuivi({ candidature: c, maintenant, onOuvrir, onSupprimer }) {
  const { offre } = c
  const formulaire = BADGES_FORMULAIRE[c.formulaire_statut]
  const pluriel = c.reponses_non_lues > 1 ? 's' : ''
  return (
    <li className="carte-suivi">
      <button type="button" className="carte-suivi__corps" onClick={onOuvrir}>
        <Avatar nom={offre.entreprise} forme="carre" taille="sm" />
        <span className="carte-suivi__texte">
          <span className="carte-suivi__titre">{offre.titre}</span>
          <span className="carte-suivi__entreprise">{offre.entreprise}</span>
          <span className="carte-suivi__date texte-secondaire">{libelleDate(c, maintenant)}</span>
          {c.prochain_entretien && (
            <span className="carte-suivi__date">Entretien : {dateEntretien(c.prochain_entretien.le)}</span>
          )}
          <span className="carte-suivi__badges">
            {offre.spontanee && <span className="badge badge--accent">Spontanée</span>}
            {c.reponses_non_lues > 0 && (
              <span className="badge badge--alerte">
                <span className="carte-suivi__pastille" aria-hidden="true" />
                {c.reponses_non_lues} réponse{pluriel} non lue{pluriel}
              </span>
            )}
            {c.nb_relances > 0 && (
              <span className="badge">
                {c.nb_relances} relance{c.nb_relances > 1 ? 's' : ''}
              </span>
            )}
            {formulaire && <span className={`badge ${formulaire.classe}`}>{formulaire.libelle}</span>}
            {c.derniere_reponse?.automatique && (
              <span className="badge badge--accent">Réponse automatique</span>
            )}
          </span>
        </span>
      </button>
      <div className="carte-suivi__actions">
        <Button
          small
          variant={c.a_relancer ? 'primary' : 'secondary'}
          href={`#/candidature/${offre.id}`}
          aria-label={`${libelleAction(c.etape)} : ${offre.titre}, ${offre.entreprise}`}
        >
          {libelleAction(c.etape)}
        </Button>
        {offre.statut === 'acceptee' && (
          <Button
            small
            variant="secondary"
            href={`#/candidature/${offre.id}`}
            aria-label={`Démarches : ${offre.titre}, ${offre.entreprise}`}
          >
            Démarches
          </Button>
        )}
        {offre.url && (
          <Button
            small
            variant="secondary"
            icon="externe"
            href={offre.url}
            externe
            aria-label={`${offre.spontanee ? 'Voir l’entreprise' : 'Voir l’annonce'} : ${offre.titre} (nouvel onglet)`}
          >
            {offre.spontanee ? 'Voir l’entreprise' : 'Voir l’annonce'}
          </Button>
        )}
        <Button
          small
          variant="tertiary"
          danger
          icon="poubelle"
          className="carte-suivi__supprimer"
          onClick={onSupprimer}
          aria-label={`Supprimer : ${offre.titre} chez ${offre.entreprise}`}
        />
      </div>
    </li>
  )
}
