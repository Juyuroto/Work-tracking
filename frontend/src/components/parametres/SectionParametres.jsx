import { useId } from 'react'
import Card from '../Card'
import Icon from '../Icon'
import '../../styles/SectionParametres.css'

export default function SectionParametres({ id, titre, icone, description, etat, className = '', children }) {
  const titreId = useId()
  return (
    <Card id={id} tabIndex={-1} aria-labelledby={titreId} className={`section-parametres ${className}`}>
      <div className="section-parametres__entete">
        <span className="section-parametres__icone">
          <Icon name={icone} />
        </span>
        <div>
          <h2 id={titreId}>{titre}</h2>
          <p className="section-parametres__description">{description}</p>
        </div>
      </div>
      <p
        className={`section-parametres__etat${etat?.message ? ' section-parametres__etat--erreur' : ''}`}
        aria-live="polite"
        role={etat?.message ? 'alert' : 'status'}
      >
        {etat?.ok && (
          <>
            <Icon name="coche" size="sm" /> Enregistré
          </>
        )}
        {etat?.message && `Non enregistré : ${etat.message}`}
      </p>
      <div className="section-parametres__corps">{children}</div>
    </Card>
  )
}
