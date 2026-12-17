import Avatar from '../Avatar'
import Button from '../Button'
import { indexCouleur } from '../../utils/format'
import { lienLinkedin, lienMail, lienTel } from './liens'
import '../../styles/ContactCard.css'

export default function ContactCard({ contact, offres = [], onModifier, onEcrire }) {
  const { nom, poste, entreprise, notes, email, telephone, linkedin } = contact
  const mail = lienMail(email)
  const tel = lienTel(telephone)
  const profil = lienLinkedin(linkedin)

  return (
    <li className="liste-reset contact-card">
      <div className={`contact-card__bandeau contact-card__bandeau--c${indexCouleur(nom)}`} aria-hidden="true" />
      <Avatar nom={nom} taille="lg" className="contact-card__avatar" />
      <div className="contact-card__corps">
        <h3 className="contact-card__nom">{nom}</h3>
        {poste && <p className="contact-card__poste">{poste}</p>}
        {entreprise && <p className="contact-card__entreprise texte-secondaire">{entreprise}</p>}
        {notes && <p className="contact-card__notes texte-secondaire">{notes}</p>}
        {offres.length > 0 && (
          <div className="contact-card__offres">
            {offres.length === 1 ? (
              <a href={`#/candidature/${offres[0].id}`}>1 offre chez {entreprise}</a>
            ) : (
              <>
                <p>
                  {offres.length} offres chez {entreprise}
                </p>
                <ul className="liste-reset">
                  {offres.map((o) => (
                    <li key={o.id}>
                      <a href={`#/candidature/${o.id}`}>{o.titre}</a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
      <div className="contact-card__actions">
        {mail && <Button variant="tertiary" icon="mail" href={mail} aria-label={`Écrire à ${nom}`} />}
        {tel && <Button variant="tertiary" icon="telephone" href={tel} aria-label={`Appeler ${nom}`} />}
        {profil && (
          <Button variant="tertiary" icon="externe" href={profil} externe aria-label={`Profil LinkedIn de ${nom} (nouvel onglet)`} />
        )}
        <Button variant="secondary" small icon="lettre" onClick={() => onEcrire(contact)} aria-label={`Écrire un message à ${nom}`}>
          Écrire un message
        </Button>
        <Button variant="secondary" small onClick={() => onModifier(contact)} aria-label={`Modifier ${nom}`}>
          Modifier
        </Button>
      </div>
    </li>
  )
}
