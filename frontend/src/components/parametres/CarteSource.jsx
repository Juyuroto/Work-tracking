import Button from '../Button'
import CompteSite from './CompteSite'
import Favicon from './Favicon'
import Interrupteur from './Interrupteur'
import '../../styles/CarteSource.css'

export default function CarteSource({ source, onBascule, onCompte, compte, onComptesChange, onModifier, onSupprimer }) {
  return (
    <li className={`carte-source${source.active ? '' : ' carte-source--inactive'}`}>
      <Favicon key={source.url} nom={source.nom} url={source.url} inactif={!source.active} />
      <div className="carte-source__texte">
        <p className="carte-source__nom">{source.nom}</p>
        <p className="carte-source__url">{source.url}</p>
      </div>
      <div className="carte-source__actions">
        <Interrupteur actif={source.active} onChange={onBascule} aria-label={`${onCompte ? 'Préparer les formulaires de' : 'Chercher sur'} ${source.nom}`} />
        <Button variant="tertiary" small icon="crayon" aria-label={`Modifier ${source.nom}`} onClick={onModifier} />
        <Button variant="tertiary" small icon="poubelle" aria-label={`Supprimer ${source.nom}`} onClick={onSupprimer} />
      </div>
      {onCompte && (
        <>
          <Interrupteur
            className="carte-source__compte"
            actif={source.compte}
            onChange={onCompte}
            aria-expanded={source.compte}
            aria-controls={`compte-${source.url}`}
          >
            Demande un compte
          </Interrupteur>
          {!source.compte && compte && (
            <p className="carte-source__aide texte-secondaire">Identifiants gardés, réactive pour les utiliser</p>
          )}
          <CompteSite id={`compte-${source.url}`} domaine={source.url} compte={compte} ouvert={source.compte} onChange={onComptesChange} />
        </>
      )}
    </li>
  )
}
