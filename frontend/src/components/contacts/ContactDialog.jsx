import { useState } from 'react'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Field from '../Field'
import { api } from '../../services/api'
import { estUrlWeb } from './liens'
import '../../styles/ContactDialog.css'

const VIDE = { nom: '', entreprise: '', poste: '', email: '', telephone: '', linkedin: '', notes: '', dernier_echange_le: '', relance_le: '' }
const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function valider(valeurs) {
  const erreurs = {}
  if (!valeurs.nom.trim()) erreurs.nom = 'Le nom est obligatoire.'
  if (valeurs.email.trim() && !FORMAT_EMAIL.test(valeurs.email.trim())) erreurs.email = 'Adresse e-mail invalide.'
  if (valeurs.linkedin.trim() && !estUrlWeb(valeurs.linkedin.trim())) {
    erreurs.linkedin = "L'adresse doit commencer par https:// ou http://."
  }
  return erreurs
}

export default function ContactDialog({ contact, onClose, onSaved, onDeleted }) {
  const edition = Boolean(contact)
  const [valeurs, setValeurs] = useState(() =>
    edition ? Object.fromEntries(Object.keys(VIDE).map((k) => [k, contact[k] ?? ''])) : VIDE,
  )
  const [erreurs, setErreurs] = useState({})
  const [erreurServeur, setErreurServeur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [confirmation, setConfirmation] = useState(false)

  const champ = (nom) => ({
    name: nom,
    value: valeurs[nom],
    error: erreurs[nom],
    onChange: (e) => setValeurs((v) => ({ ...v, [nom]: e.target.value })),
  })

  const enregistrer = async (e) => {
    e.preventDefault()
    const trouvees = valider(valeurs)
    setErreurs(trouvees)
    setErreurServeur('')
    if (Object.keys(trouvees).length) return
    const donnees = Object.fromEntries(Object.keys(VIDE).map((k) => [k, valeurs[k].trim()]))
    donnees.dernier_echange_le ||= null
    donnees.relance_le ||= null
    setEnvoi(true)
    try {
      const resultat = edition ? await api.updateContact(contact.id, donnees) : await api.createContact(donnees)
      onSaved(resultat, edition)
    } catch (err) {
      setErreurServeur(err.message)
      setEnvoi(false)
    }
  }

  const supprimer = async () => {
    setConfirmation(false)
    setEnvoi(true)
    try {
      await api.deleteContact(contact.id)
      onDeleted(contact)
    } catch (err) {
      setErreurServeur(err.message)
      setEnvoi(false)
    }
  }

  return (
    <>
      <Dialog
        title={edition ? 'Modifier le contact' : 'Ajouter un contact'}
        onClose={onClose}
        footer={
          <>
            {edition && (
              <Button variant="tertiary" danger className="contact-dialog__supprimer" disabled={envoi} onClick={() => setConfirmation(true)}>
                Supprimer
              </Button>
            )}
            <Button variant="tertiary" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" form="contact-form" disabled={envoi}>
              Enregistrer
            </Button>
          </>
        }
      >
        <form id="contact-form" className="contact-dialog__form" onSubmit={enregistrer} noValidate>
          {erreurServeur && (
            <p className="contact-dialog__erreur" role="alert">
              {erreurServeur}
            </p>
          )}
          <Field label="Nom" required autoComplete="off" data-autofocus {...champ('nom')} />
          <Field label="Entreprise" autoComplete="organization" {...champ('entreprise')} />
          <Field label="Poste" autoComplete="off" {...champ('poste')} />
          <Field label="E-mail" type="email" autoComplete="off" {...champ('email')} />
          <Field label="Téléphone" type="tel" autoComplete="off" {...champ('telephone')} />
          <Field label="Profil LinkedIn" type="url" hint="https://…" autoComplete="off" {...champ('linkedin')} />
          <Field label="Notes" as="textarea" rows={4} {...champ('notes')} />
          <Field label="Dernier échange" type="date" {...champ('dernier_echange_le')} />
          <Field label="Me le rappeler le" type="date" {...champ('relance_le')} />
        </form>
      </Dialog>
      {confirmation && (
        <ConfirmDialog
          title="Supprimer ce contact ?"
          text={`${contact.nom} sera supprimé définitivement.`}
          onConfirm={supprimer}
          onCancel={() => setConfirmation(false)}
        />
      )}
    </>
  )
}
