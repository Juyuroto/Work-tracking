import { useId, useState } from 'react'
import Field from '../Field'
import Button from '../Button'
import Icon from '../Icon'
import { SECTEURS } from '../../utils/domaines'
import '../../styles/DomainesField.css'

const MAX = 500
const SEPARATEUR = ', '

const cle = (texte) => texte.toLowerCase()
const normaliser = (texte) => cle(texte).normalize('NFD').replace(/\p{M}/gu, '')

function decouper(chaine) {
  const vus = new Set()
  return (chaine ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter((d) => d && !vus.has(cle(d)) && vus.add(cle(d)))
}

export default function DomainesField({ value, onChange }) {
  const id = useId()
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState('')
  const choisis = decouper(value)
  const choisisCles = new Set(choisis.map(cle))
  const filtre = normaliser(saisie.trim())
  const texte = saisie.replace(/,/g, ' ').replace(/\s+/g, ' ').trim()
  const tous = SECTEURS.flatMap((s) => s.domaines)
  const existant = texte && tous.find((d) => cle(d) === cle(texte))
  const exact = texte && (existant || choisisCles.has(cle(texte)))

  const appliquer = (liste) => {
    const chaine = liste.join(SEPARATEUR)
    if (chaine.length > MAX) {
      setErreur(`La liste dépasse ${MAX} caractères : retire un domaine avant d'en ajouter.`)
      return false
    }
    setErreur('')
    onChange(chaine)
    return true
  }

  const basculer = (nom) =>
    appliquer(choisisCles.has(cle(nom)) ? choisis.filter((d) => cle(d) !== cle(nom)) : [...choisis, nom])

  const ajouter = () => {
    if (!texte) return
    const nom = existant || texte
    if (!choisisCles.has(cle(nom)) && !appliquer([...choisis, nom])) return
    setSaisie('')
  }

  const secteurs = SECTEURS.map((s) => ({
    ...s,
    domaines: s.domaines.filter((d) => !filtre || normaliser(d).includes(filtre)),
  })).filter((s) => s.domaines.length)

  return (
    <div className="domaines-field" role="group" aria-labelledby={`${id}-titre`}>
      <span id={`${id}-titre`} className="domaines-field__titre">Domaines</span>
      <p className="domaines-field__aide">
        Choisis un ou plusieurs domaines, ou ajoute le tien. L'agent ne cherche rien sans domaine.
      </p>

      {choisis.length > 0 && (
        <ul className="domaines-field__pastilles">
          {choisis.map((nom) => (
            <li key={cle(nom)} className="domaines-field__pastille">
              {nom}
              <button
                type="button"
                className="domaines-field__retirer"
                aria-label={`Retirer ${nom}`}
                onClick={() => basculer(nom)}
              >
                <Icon name="croix" size="sm" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Field
        label="Rechercher ou ajouter un domaine"
        type="search"
        autoComplete="off"
        data-autofocus
        value={saisie}
        error={erreur}
        onChange={(e) => {
          setSaisie(e.target.value)
          setErreur('')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            ajouter()
          }
        }}
      />
      {texte && !exact && (
        <Button variant="secondary" small icon="plus" className="domaines-field__ajout" onClick={ajouter}>
          Ajouter « {texte} »
        </Button>
      )}

      {secteurs.length > 0 && (
        <div className="domaines-field__liste">
          {secteurs.map((s) => (
            <details key={s.nom} className="domaines-field__secteur" open={filtre ? true : undefined}>
              <summary className="domaines-field__resume">{s.nom}</summary>
              <fieldset className="domaines-field__groupe">
                <legend className="domaines-field__legende">{s.nom}</legend>
                {s.domaines.map((nom) => (
                  <label key={nom} className="domaines-field__option">
                    <input
                      type="checkbox"
                      className="domaines-field__case"
                      checked={choisisCles.has(cle(nom))}
                      onChange={() => basculer(nom)}
                    />
                    {nom}
                  </label>
                ))}
              </fieldset>
            </details>
          ))}
        </div>
      )}
      {filtre && secteurs.length === 0 && (
        <p className="domaines-field__aide">Aucun domaine ne correspond.</p>
      )}
    </div>
  )
}
