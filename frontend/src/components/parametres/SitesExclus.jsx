import { useId, useState } from 'react'
import Button from '../Button'
import Field from '../Field'
import Icon from '../Icon'
import '../../styles/SitesExclus.css'

export default function SitesExclus({ exclus, onChange }) {
  const titreId = useId()
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState('')

  const ajouter = async (e) => {
    e.preventDefault()
    setErreur('')
    try {
      await onChange([...exclus, saisie.trim()], { local: true })
      setSaisie('')
    } catch (err) {
      setErreur(err.message)
    }
  }

  return (
    <div className="sites-exclus">
      <h3 id={titreId}>Sites exclus</h3>
      <p className="texte-secondaire">La veille ignore les offres de ces sites.</p>
      {exclus.length > 0 && (
        <ul className="sites-exclus__liste" aria-labelledby={titreId}>
          {exclus.map((domaine) => (
            <li key={domaine} className="sites-exclus__pastille">
              <span>{domaine}</span>
              <button
                type="button"
                className="sites-exclus__retirer"
                aria-label={`Retirer ${domaine}`}
                onClick={() => onChange(exclus.filter((d) => d !== domaine)).catch(() => {})}
              >
                <Icon name="croix" size="sm" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="sites-exclus__form" onSubmit={ajouter}>
        <Field
          label="Exclure un site"
          value={saisie}
          maxLength={200}
          required
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          error={erreur}
          onChange={(e) => setSaisie(e.target.value)}
        />
        <Button type="submit" variant="secondary" icon="plus">
          Exclure
        </Button>
      </form>
    </div>
  )
}
