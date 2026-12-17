import { useCallback, useEffect, useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import EtatTache from '../EtatTache'
import { api } from '../../services/api'
import { estUrlWeb } from './liens'
import useTache from '../../utils/useTache'
import '../../styles/EvenementsCard.css'

const TYPES = { forum: 'Forum', job_dating: 'Job dating', salon: 'Salon', webinaire: 'Webinaire', autre: 'Autre' }

const jourLisible = (iso) => {
  const [annee, mois, jour] = iso.split('-').map(Number)
  return new Date(annee, mois - 1, jour).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
}

export default function EvenementsCard() {
  const [donnees, setDonnees] = useState(null)
  const [erreurChargement, setErreurChargement] = useState('')

  const recharger = useCallback((signal) => {
    api
      .fetchEvenements(signal)
      .then((d) => {
        setDonnees(d)
        setErreurChargement('')
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setErreurChargement(e.message)
      })
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    recharger(controle.signal)
    return () => controle.abort()
  }, [recharger])

  const { tache, active, erreur, lancer, annuler } = useTache('evenements', '', () => recharger())
  const chercher = () => lancer(() => api.chercherEvenements())

  const masquer = async (id) => {
    try {
      await api.updateEvenement(id, { masque: true })
      setDonnees((d) => ({ ...d, evenements: d.evenements.filter((e) => e.id !== id) }))
    } catch (e) {
      setErreurChargement(e.message)
    }
  }

  const evenements = donnees?.evenements ?? []

  return (
    <Card className="evenements-card" aria-labelledby="evenements-titre">
      <h2 id="evenements-titre" className="evenements-card__titre">
        Forums et job datings
      </h2>
      <Button variant="secondary" icon="recherche" onClick={chercher} disabled={active}>
        Chercher
      </Button>
      <EtatTache tache={tache} erreur={erreur} onAnnuler={annuler} onReessayer={chercher} libelle="Claude cherche des événements…" />
      {erreurChargement && (
        <p className="evenements-card__erreur" role="alert">
          {erreurChargement}
        </p>
      )}
      {donnees?.le && (
        <p className="texte-secondaire">
          Dernière recherche : {new Date(donnees.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
        </p>
      )}
      {donnees && !evenements.length && (
        <p className="texte-secondaire">Aucun événement à venir. Lance une recherche pour en trouver.</p>
      )}
      {evenements.length > 0 && (
        <ul className="liste-reset evenements-card__liste">
          {evenements.map((e) => (
            <li key={e.id} className="evenements-card__item">
              <p className="evenements-card__date">{jourLisible(e.debut)}</p>
              <p className="evenements-card__nom">
                {estUrlWeb(e.url) ? (
                  <a href={e.url} target="_blank" rel="noopener noreferrer">
                    {e.titre}
                  </a>
                ) : (
                  e.titre
                )}
              </p>
              <p className="evenements-card__meta">
                <span className="badge badge--accent">{TYPES[e.type] ?? TYPES.autre}</span>
                <span className="texte-secondaire">{e.en_ligne ? 'En ligne' : e.lieu || 'En ligne'}</span>
              </p>
              {e.description && <p className="evenements-card__description texte-secondaire">{e.description}</p>}
              <Button variant="tertiary" small onClick={() => masquer(e.id)} aria-label={`Masquer ${e.titre}`}>
                Masquer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
