import { useRef, useState } from 'react'
import Button from '../Button'
import Dialog from '../Dialog'
import EtatTache from '../EtatTache'
import Field from '../Field'
import { api } from '../../services/api'
import { lienLinkedin, lienMail } from './liens'
import { lienMailMessage, memeEntreprise } from '../../utils/reseau'
import useTache from '../../utils/useTache'
import '../../styles/MessageDialog.css'

const BUTS = [
  ['prise_de_contact', 'Prendre contact'],
  ['conseil', 'Demander un conseil'],
  ['recommandation', 'Demander une recommandation'],
  ['relance', 'Relancer'],
]

function Resultat({ contact, message }) {
  const [objet, setObjet] = useState(message.objet ?? '')
  const [texte, setTexte] = useState(message.texte ?? '')
  const [copie, setCopie] = useState('')
  const zone = useRef(null)
  const profil = lienLinkedin(contact.linkedin)
  const adresse = lienMail(contact.email) ? contact.email : null

  const copier = async () => {
    try {
      if (window.isSecureContext && navigator.clipboard) {
        await navigator.clipboard.writeText(texte)
      } else {
        zone.current.focus()
        zone.current.select()
        if (!document.execCommand('copy')) throw new Error('copie refusée')
      }
      setCopie('Message copié.')
    } catch {
      zone.current.focus()
      zone.current.select()
      setCopie('Copie impossible : le texte est sélectionné, copie-le à la main.')
    }
  }

  return (
    <div className="message-dialog__resultat">
      <Field label="Objet (pour un mail)" value={objet} onChange={(e) => setObjet(e.target.value)} />
      <Field label="Message" as="textarea" rows={10} ref={zone} value={texte} onChange={(e) => setTexte(e.target.value)} />
      <div className="message-dialog__actions">
        <Button icon="copier" onClick={copier} disabled={!texte}>
          Copier
        </Button>
        {profil && (
          <Button variant="secondary" icon="externe" href={profil} externe>
            Ouvrir LinkedIn
          </Button>
        )}
        {adresse && (
          <Button variant="secondary" icon="mail" href={lienMailMessage(adresse, objet, texte)}>
            Écrire un mail
          </Button>
        )}
      </div>
      <p className="message-dialog__copie texte-secondaire" role="status">
        {copie}
      </p>
    </div>
  )
}

export default function MessageDialog({ contact, offres, onClose, onFini }) {
  const [but, setBut] = useState('prise_de_contact')
  const [offreId, setOffreId] = useState('')
  const { tache, active, erreur, lancer, annuler } = useTache('message', contact.id, onFini)

  const proposees = [...offres].sort(
    (a, b) => memeEntreprise(contact.entreprise, b.entreprise) - memeEntreprise(contact.entreprise, a.entreprise),
  )
  const recommandation = but === 'recommandation'
  const offreChoisie = proposees.some((o) => o.id === offreId) ? offreId : (proposees[0]?.id ?? '')
  const sansOffre = recommandation && !offreChoisie
  const rediger = () =>
    lancer(() => api.demanderMessageContact(contact.id, { but, offre_id: recommandation ? offreChoisie : '' }))

  return (
    <Dialog
      title={`Écrire à ${contact.nom}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Fermer
          </Button>
          <Button icon="etincelle" onClick={rediger} disabled={active || sansOffre}>
            {contact.message ? 'Rédiger à nouveau' : 'Rédiger'}
          </Button>
        </>
      }
    >
      <div className="message-dialog">
        <Field label="But du message" as="select" value={but} onChange={(e) => setBut(e.target.value)} data-autofocus>
          {BUTS.map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </Field>
        {recommandation && (
          <Field
            label="Offre concernée"
            as="select"
            value={offreChoisie}
            onChange={(e) => setOffreId(e.target.value)}
            hint={sansOffre ? 'Ajoute une offre pour demander une recommandation.' : undefined}
          >
            {proposees.map((o) => (
              <option key={o.id} value={o.id}>
                {o.titre} — {o.entreprise}
              </option>
            ))}
          </Field>
        )}
        <EtatTache tache={tache} erreur={erreur} onAnnuler={annuler} onReessayer={rediger} libelle="Claude rédige le message…" />
        {contact.message && <Resultat key={contact.message.le} contact={contact} message={contact.message} />}
        <p className="texte-secondaire">L’app n’envoie rien : tu copies ou ouvres le message, puis tu l’envoies toi-même.</p>
      </div>
    </Dialog>
  )
}
