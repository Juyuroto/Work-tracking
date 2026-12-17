import { useState } from 'react'
import { api } from '../../services/api'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import SectionParametres from './SectionParametres'
import '../../styles/RemiseAZeroSection.css'

export default function RemiseAZeroSection() {
  const [confirmation, setConfirmation] = useState(false)
  const [fait, setFait] = useState(false)
  const [erreur, setErreur] = useState('')

  const effacer = async () => {
    setConfirmation(false)
    setFait(false)
    setErreur('')
    try {
      await api.reinitialiser()
      setFait(true)
      window.dispatchEvent(new Event('suivi-maj'))
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <SectionParametres
      id="remise"
      titre="Remise à zéro"
      icone="poubelle"
      description="Efface toutes les offres, les lettres et CV adaptés, les brouillons, l’historique des envois, les réponses, les entreprises et les événements trouvés. Ton CV, ta lettre d’origine, tes contacts, tes critères de recherche et ces réglages sont gardés."
      className="section-parametres--danger"
    >
      <div>
        <Button danger onClick={() => setConfirmation(true)}>
          Tout remettre à zéro
        </Button>
      </div>
      <p className="remise__fait" role="status">
        {fait && 'Tout a été remis à zéro.'}
      </p>
      {erreur && (
        <p className="remise__erreur" role="alert">
          {erreur}
        </p>
      )}
      {confirmation && (
        <ConfirmDialog
          title="Tout remettre à zéro ?"
          text="Cette action est définitive : toutes tes offres et candidatures seront effacées."
          confirmLabel="Tout effacer"
          onConfirm={effacer}
          onCancel={() => setConfirmation(false)}
        />
      )}
    </SectionParametres>
  )
}
