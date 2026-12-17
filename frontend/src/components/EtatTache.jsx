import { useEffect, useRef, useState } from 'react'
import { estActive } from '../utils/useTache'
import Button from './Button'
import BoutonAnnuler from './BoutonAnnuler'
import '../styles/EtatTache.css'

function duree(s) {
  if (s < 60) return `${s} s`
  const min = Math.floor(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`
}

function Attente({ tache, libelle, onAnnuler }) {
  const debut = useRef(Date.now())
  const [secondes, setSecondes] = useState(0)

  useEffect(() => {
    debut.current = Date.now()
    setSecondes(0)
    const minuteur = setInterval(() => setSecondes(Math.round((Date.now() - debut.current) / 1000)), 1000)
    return () => clearInterval(minuteur)
  }, [tache.id, tache.statut])

  return (
    <div className="etat-tache" role="status">
      <span className="etat-tache__texte">
        {tache.statut === 'demandee' ? 'En attente de Claude…' : libelle}
        <span aria-hidden="true"> depuis {duree(secondes)}</span>
      </span>
      {onAnnuler && <BoutonAnnuler label="Annuler la tâche de Claude" action={onAnnuler} />}
    </div>
  )
}

export default function EtatTache({ tache, erreur = '', onAnnuler, onReessayer, libelle = 'Claude s’en occupe…' }) {
  if (estActive(tache)) return <Attente key={tache.id} tache={tache} libelle={libelle} onAnnuler={onAnnuler} />
  if (!erreur) return null
  return (
    <div className="etat-tache etat-tache--erreur" role="alert">
      <span className="etat-tache__texte">{erreur}</span>
      {onReessayer && (
        <Button variant="secondary" small onClick={onReessayer}>
          Réessayer
        </Button>
      )}
    </div>
  )
}
