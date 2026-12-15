import { useState } from 'react'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Field from '../Field'
import { api } from '../../services/api'
import '../../styles/CompteSite.css'

const ressembleAUnEmail = (valeur) => /^\S+@\S+$/.test(valeur)

export default function CompteSite({ id, domaine, compte, ouvert, onChange }) {
  const enregistre = compte?.identifiant
  const [identifiant, setIdentifiant] = useState(enregistre ?? '')
  const [vu, setVu] = useState(enregistre)
  const [motDePasse, setMotDePasse] = useState('')
  const [visible, setVisible] = useState(false)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [confirmation, setConfirmation] = useState(false)

  if (vu !== enregistre) {
    setVu(enregistre)
    setIdentifiant(enregistre ?? '')
  }

  const soumettre = async (event) => {
    event.preventDefault()
    setOccupe(true)
    setMessage('')
    setErreur('')
    try {
      await api.saveCompteSite({ domaine, identifiant: identifiant.trim(), mot_de_passe: motDePasse })
      setMotDePasse('')
      setVisible(false)
      setMessage('Enregistré')
      await onChange()
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  const effacer = async () => {
    setConfirmation(false)
    setMessage('')
    setErreur('')
    try {
      await api.deleteCompteSite(domaine)
      setMotDePasse('')
      setIdentifiant('')
      await onChange()
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <div className={`compte-site${ouvert ? ' compte-site--ouvert' : ''}`}>
      <div className="compte-site__contenu" id={id} inert={!ouvert}>
        <form className="compte-site__form" onSubmit={soumettre}>
          {enregistre && <span className="badge badge--succes compte-site__pastille">Identifiants enregistrés ✓</span>}
          <Field
            label="Identifiant"
            type={ressembleAUnEmail(identifiant) ? 'email' : 'text'}
            autoComplete="username"
            value={identifiant}
            onChange={(e) => setIdentifiant(e.target.value)}
            required
          />
          <div className="compte-site__mdp">
            <Field
              label="Mot de passe"
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder={enregistre ? '•••••••• (enregistré)' : undefined}
              hint={enregistre ? 'Laisse vide pour garder le mot de passe actuel' : undefined}
              required={!enregistre}
            />
            <Button variant="tertiary" small aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? 'Masquer' : 'Afficher'}
            </Button>
          </div>
          <div className="compte-site__actions">
            <Button type="submit" disabled={occupe}>
              Enregistrer
            </Button>
            {enregistre && (
              <Button variant="secondary" onClick={() => setConfirmation(true)}>
                Effacer les identifiants
              </Button>
            )}
          </div>
          <p className="compte-site__statut texte-secondaire" role="status" aria-live="polite">
            {message}
          </p>
          {erreur && (
            <p className="compte-site__erreur" role="alert">
              {erreur}
            </p>
          )}
        </form>
      </div>
      {confirmation && (
        <ConfirmDialog
          title="Effacer les identifiants ?"
          text="L’agent ne pourra plus se connecter à ce site."
          confirmLabel="Effacer"
          onCancel={() => setConfirmation(false)}
          onConfirm={effacer}
        />
      )}
    </div>
  )
}
