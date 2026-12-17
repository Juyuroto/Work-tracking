import { useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import Field from '../Field'
import { api } from '../../services/api'
import { lieuValide } from '../../utils/entreprises'
import '../../styles/RechercheEntreprises.css'

export default function RechercheEntreprises({ options, secteurInitial, onFini }) {
  const [secteur, setSecteur] = useState(secteurInitial)
  const [lieu, setLieu] = useState('')
  const [tailles, setTailles] = useState([])
  const [erreurLieu, setErreurLieu] = useState('')
  const [erreur, setErreur] = useState('')
  const [retour, setRetour] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const basculer = (cle) =>
    setTailles((liste) => (liste.includes(cle) ? liste.filter((t) => t !== cle) : [...liste, cle]))

  const chercher = async (e) => {
    e.preventDefault()
    setRetour('')
    setErreur('')
    if (!lieuValide(lieu)) {
      setErreurLieu('Indique un département (33, 2A, 974) ou un code postal (33000).')
      return
    }
    setErreurLieu('')
    setEnvoi(true)
    try {
      const { ajoutees, total } = await api.chercherEntreprises({ secteur, lieu: lieu.trim().toUpperCase(), tailles })
      setRetour(`${ajoutees} ajoutée${ajoutees > 1 ? 's' : ''} sur ${total}`)
      onFini()
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Card as="form" className="recherche-entreprises" onSubmit={chercher} noValidate>
      <h2 className="recherche-entreprises__titre">Chercher des entreprises</h2>
      <Field as="select" label="Secteur" value={secteur} onChange={(e) => setSecteur(e.target.value)}>
        {options.secteurs.map((s) => (
          <option key={s.cle} value={s.cle}>
            {s.nom}
          </option>
        ))}
      </Field>
      <Field
        label="Département ou code postal"
        value={lieu}
        onChange={(e) => setLieu(e.target.value)}
        error={erreurLieu}
        hint="33, 2A, 33000…"
        maxLength={5}
        autoComplete="off"
      />
      <fieldset className="recherche-entreprises__tailles">
        <legend className="field__label">Taille</legend>
        {options.tailles.map((t) => (
          <label key={t.cle} className="recherche-entreprises__taille">
            <input type="checkbox" checked={tailles.includes(t.cle)} onChange={() => basculer(t.cle)} />
            {t.nom}
          </label>
        ))}
      </fieldset>
      <Button type="submit" disabled={envoi}>
        {envoi ? 'Recherche…' : 'Chercher'}
      </Button>
      <p role="status" className="recherche-entreprises__retour">
        {retour}
      </p>
      {erreur && (
        <p className="field__error" role="alert">
          {erreur}
        </p>
      )}
      <p className="texte-secondaire recherche-entreprises__source">
        Source : annuaire public des entreprises (data.gouv.fr)
      </p>
    </Card>
  )
}
