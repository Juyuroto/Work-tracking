import { useState } from 'react'
import Avatar from '../Avatar'
import Button from '../Button'
import Field from '../Field'
import { lienMail } from '../contacts/liens'
import '../../styles/EntrepriseRow.css'

export default function EntrepriseRow({ entreprise: e, coche, onCoche, occupe, onStatut, onRetenir, onEmail }) {
  const [edition, setEdition] = useState(false)
  const [email, setEmail] = useState('')
  const [erreur, setErreur] = useState('')

  const ouvrir = () => {
    setEmail(e.email)
    setErreur('')
    setEdition(true)
  }

  const enregistrer = async (ev) => {
    ev.preventDefault()
    const valeur = email.trim()
    if (valeur && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur)) {
      setErreur('Adresse mail invalide.')
      return
    }
    if (await onEmail(valeur)) setEdition(false)
  }

  const details = [e.ville, e.activite, e.effectif?.replace(/(\d) (?=\d)/g, '$1\u00a0')].filter(Boolean).join(' · ')

  return (
    <li className="entreprise-row">
      {onCoche && (
        <label className="entreprise-row__coche">
          <input type="checkbox" checked={coche} onChange={onCoche} />
          <span className="visually-hidden">Choisir {e.nom}</span>
        </label>
      )}
      <Avatar nom={e.nom} forme="carre" />
      <div className="entreprise-row__corps">
        <p className="entreprise-row__titre">
          {e.nom}
          {e.pertinence && (
            <span className={`badge ${e.pertinence >= 4 ? 'badge--succes' : e.pertinence >= 3 ? 'badge--accent' : ''}`}>
              Pertinence {e.pertinence}/5
            </span>
          )}
        </p>
        <p className="texte-secondaire">{details}</p>
        {e.pourquoi && <p className="entreprise-row__pourquoi">{e.pourquoi}</p>}
        <p className="entreprise-row__contact">
          {lienMail(e.email) ? <a href={lienMail(e.email)}>{e.email}</a> : <span className="texte-secondaire">{e.analysee_le ? "Pas d'adresse publique" : 'Pas encore étudiée'}</span>}
          {e.site && (
            <a href={e.site} target="_blank" rel="noopener noreferrer">
              Site<span className="visually-hidden"> de {e.nom} (nouvel onglet)</span>
            </a>
          )}
        </p>
        {edition ? (
          <form className="entreprise-row__edition" onSubmit={enregistrer} noValidate>
            <Field
              type="email"
              label={`Adresse mail de ${e.nom}`}
              value={email}
              onChange={(ev) => setEmail(ev.target.value)}
              error={erreur}
              maxLength={200}
              autoComplete="off"
            />
            <Button type="submit" small>
              Enregistrer
            </Button>
            <Button variant="tertiary" small onClick={() => setEdition(false)}>
              Annuler
            </Button>
          </form>
        ) : (
          <div className="entreprise-row__actions">
            {e.statut === 'proposee' && (
              <Button small disabled={occupe} onClick={onRetenir}>
                Retenir
              </Button>
            )}
            {e.statut === 'retenue' && e.offre_id && (
              <Button small href={`#/candidature/${e.offre_id}`}>
                Préparer la candidature
              </Button>
            )}
            {e.statut === 'proposee' && (
              <Button variant="secondary" small disabled={occupe} onClick={() => onStatut('ecartee')}>
                Écarter
              </Button>
            )}
            {e.statut === 'ecartee' && (
              <Button variant="secondary" small disabled={occupe} onClick={() => onStatut('proposee')}>
                Remettre
              </Button>
            )}
            <Button variant="tertiary" small icon="crayon" onClick={ouvrir}>
              {e.email ? "Changer l'adresse" : 'Ajouter une adresse'}
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}
