import { useState } from 'react'
import Button from '../Button'
import Dialog from '../Dialog'
import Field from '../Field'
import { LIBELLES_TELETRAVAIL } from '../../utils/format'

const VIDE = { url: '', titre: '', entreprise: '', lieu: '', type: 'stage', teletravail: '', description: '' }

export default function OffreFormDialog({ onClose, onSubmit }) {
  const [valeurs, setValeurs] = useState(VIDE)
  const [erreur, setErreur] = useState('')
  const [conflit, setConflit] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  const champ = (nom) => ({
    value: valeurs[nom],
    onChange: (e) => setValeurs((v) => ({ ...v, [nom]: e.target.value })),
  })

  const envoyer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    setConflit(false)
    try {
      await onSubmit({ ...valeurs, statut: 'enregistree' })
    } catch (err) {
      setErreur(err.message)
      setConflit(err.status === 409)
      setEnvoi(false)
    }
  }

  return (
    <Dialog
      title="Ajouter une offre"
      onClose={onClose}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="offre-form" disabled={envoi}>
            Ajouter
          </Button>
        </>
      }
    >
      <form id="offre-form" className="offre-form" onSubmit={envoyer}>
        <Field label="Lien de l'annonce" type="url" required data-autofocus error={conflit ? erreur : undefined} {...champ('url')} />
        <Field label="Titre" required maxLength={300} {...champ('titre')} />
        <Field label="Entreprise" required maxLength={200} {...champ('entreprise')} />
        <Field label="Lieu" maxLength={200} {...champ('lieu')} />
        <Field as="select" label="Type" {...champ('type')}>
          <option value="stage">Stage</option>
          <option value="alternance">Alternance</option>
        </Field>
        <Field as="select" label="Télétravail" {...champ('teletravail')}>
          {Object.entries(LIBELLES_TELETRAVAIL).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </Field>
        <Field as="textarea" label="Description" maxLength={5000} {...champ('description')} />
        {erreur && !conflit && (
          <p className="field__error" role="alert">
            {erreur}
          </p>
        )}
      </form>
    </Dialog>
  )
}
