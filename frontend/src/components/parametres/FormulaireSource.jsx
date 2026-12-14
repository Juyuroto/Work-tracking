import { useState } from 'react'
import Button from '../Button'
import Field from '../Field'

export default function FormulaireSource({ id, initial, onEnvoyer, avecBouton = false, libelleBouton = 'Ajouter' }) {
  const [nom, setNom] = useState(initial?.nom ?? '')
  const [url, setUrl] = useState(initial?.url ?? '')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const envoyer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    try {
      await onEnvoyer({ nom: nom.trim(), url: url.trim() })
      if (!initial) {
        setNom('')
        setUrl('')
      }
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form id={id} className="formulaire-source" onSubmit={envoyer}>
      <Field label="Nom" value={nom} maxLength={80} required onChange={(e) => setNom(e.target.value)} />
      <Field
        label="Adresse du site"
        value={url}
        maxLength={200}
        required
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        hint="Exemple : welcometothejungle.com"
        error={erreur}
        onChange={(e) => setUrl(e.target.value)}
      />
      {avecBouton && (
        <Button type="submit" icon="plus" disabled={envoi}>
          {libelleBouton}
        </Button>
      )}
    </form>
  )
}
