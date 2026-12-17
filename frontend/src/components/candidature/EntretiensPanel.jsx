import { useState } from 'react'
import { api, fichiers } from '../../services/api'
import { dateRelative } from '../../utils/format'
import Button from '../Button'
import Card from '../Card'
import ConfirmDialog from '../ConfirmDialog'
import EntretienFiche from './EntretienFiche'
import EntretienForm, { TYPES } from './EntretienForm'
import '../../styles/EntretiensPanel.css'

const ENVOYEES = ['postulee', 'reponse', 'entretien', 'acceptee']

function dateLisible(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const minutes = d.getMinutes() ? `\u00a0${String(d.getMinutes()).padStart(2, '0')}` : ''
  return `${jour} à ${d.getHours()}\u00a0h${minutes}`
}

function Carte({ offreId, entretien, onModifier, onSupprimer, onChange }) {
  const lienValide = /^https?:\/\//i.test(entretien.lien)
  const lieuOuLien = entretien.type === 'sur_place' ? entretien.lieu : ''
  return (
    <li className="entretien-carte">
      <div className="entretien-carte__entete">
        <div>
          <h3 className="entretien-carte__date">{dateLisible(entretien.le)}</h3>
          <p className="texte-secondaire">
            {[dateRelative(entretien.le), `${entretien.duree_min} min`, TYPES[entretien.type], lieuOuLien, entretien.interlocuteur]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="entretien-carte__actions">
          <Button variant="tertiary" small icon="crayon" aria-label="Modifier l’entretien" onClick={() => onModifier(entretien)} />
          <Button variant="tertiary" small icon="poubelle" aria-label="Supprimer l’entretien" onClick={() => onSupprimer(entretien)} />
        </div>
      </div>
      {entretien.notes && <p className="entretien-carte__notes">{entretien.notes}</p>}
      <div className="entretien-carte__boutons">
        {lienValide && (
          <Button small href={entretien.lien} externe icon="visio">
            Rejoindre
          </Button>
        )}
        <Button variant="secondary" small href={fichiers.agendaIcs(offreId, entretien.id)} icon="calendrier">
          Ajouter à mon agenda
        </Button>
      </div>
      <EntretienFiche offreId={offreId} entretien={entretien} onFini={onChange} />
    </li>
  )
}

export default function EntretiensPanel({ offre, candidature, envoyee, onChange }) {
  const [edition, setEdition] = useState(null)
  const [suppression, setSuppression] = useState(null)
  const [erreur, setErreur] = useState('')
  const entretiens = [...(candidature?.entretiens ?? [])].sort((a, b) => Date.parse(a.le) - Date.parse(b.le))
  const visible = envoyee || ENVOYEES.includes(offre.statut) || entretiens.length > 0

  const supprimer = async () => {
    try {
      await api.deleteEntretien(offre.id, suppression.id)
      setSuppression(null)
      onChange()
    } catch (e) {
      setSuppression(null)
      setErreur(e.message)
    }
  }

  const fini = () => {
    setEdition(null)
    onChange()
  }

  return (
    <>
      {visible ? (
        <Card className="entretiens-panel" aria-labelledby="entretiens-titre">
          <div className="entretiens-panel__entete">
            <h2 id="entretiens-titre" className="candidature-section-titre">
              Entretiens
            </h2>
            <Button variant="secondary" small icon="plus" onClick={() => setEdition({})}>
              Ajouter un entretien
            </Button>
          </div>
          {erreur && (
            <p className="entretien-form__erreur" role="alert">
              {erreur}
            </p>
          )}
          {entretiens.length ? (
            <ul className="liste-reset entretiens-panel__liste">
              {entretiens.map((e) => (
                <Carte key={e.id} offreId={offre.id} entretien={e} onModifier={setEdition} onSupprimer={setSuppression} onChange={onChange} />
              ))}
            </ul>
          ) : (
            <p className="texte-secondaire">Aucun entretien prévu.</p>
          )}
        </Card>
      ) : (
        <div className="entretiens-panel__discret">
          <Button variant="tertiary" small icon="plus" onClick={() => setEdition({})}>
            Ajouter un entretien
          </Button>
        </div>
      )}
      {edition && <EntretienForm offreId={offre.id} entretien={edition.id ? edition : null} onFini={fini} onClose={() => setEdition(null)} />}
      {suppression && (
        <ConfirmDialog
          title="Supprimer l’entretien ?"
          text={`L’entretien du ${dateLisible(suppression.le)} sera effacé avec sa fiche.`}
          onConfirm={supprimer}
          onCancel={() => setSuppression(null)}
        />
      )}
    </>
  )
}
