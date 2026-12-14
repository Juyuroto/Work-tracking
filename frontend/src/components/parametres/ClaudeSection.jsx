import Icon from '../Icon'
import SectionParametres from './SectionParametres'
import '../../styles/ClaudeSection.css'

const MODELES = [
  { valeur: 'sonnet', nom: 'Sonnet', description: 'Rapide, recommandé' },
  { valeur: 'opus', nom: 'Opus', description: 'Plus soigné, plus lent' },
]

export default function ClaudeSection({ parametres, etat, sauver }) {
  return (
    <SectionParametres
      id="claude"
      titre="Claude"
      icone="etincelle"
      description="Le modèle qui écrit tes lettres de motivation."
      etat={etat}
    >
      <fieldset className="claude__choix">
        <legend>Modèle utilisé pour les lettres</legend>
        <div className="claude__cartes">
          {MODELES.map(({ valeur, nom, description }) => (
            <label key={valeur} className="claude__carte">
              <input
                className="claude__radio"
                type="radio"
                name="modele_lettres"
                value={valeur}
                checked={parametres.modele_lettres === valeur}
                onChange={() => sauver('claude', { modele_lettres: valeur }).catch(() => {})}
              />
              <span className="claude__nom">{nom}</span>
              <span className="claude__description">{description}</span>
              <span className="claude__coche">
                <Icon name="coche" size="sm" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </SectionParametres>
  )
}
