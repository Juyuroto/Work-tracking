import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import Button from '../Button'
import Card from '../Card'
import { ceQuiMarche, SEUIL_COMPARAISON } from '../../utils/suivi'
import GraphiqueSemaines from './GraphiqueSemaines'
import '../../styles/TableauDeBord.css'

const CLE = 'suivi-tableau-ouvert'

const lireOuvert = () => {
  try {
    const memo = localStorage.getItem(CLE)
    if (memo !== null) return memo === '1'
  } catch {
    return window.matchMedia('(min-width: 768px)').matches
  }
  return window.matchMedia('(min-width: 768px)').matches
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

export default function TableauDeBord({ maj }) {
  const [stats, setStats] = useState(null)
  const [ouvert, setOuvert] = useState(lireOuvert)

  useEffect(() => {
    const controle = new AbortController()
    api
      .fetchStatistiques(controle.signal)
      .then(setStats)
      .catch(() => {})
    return () => controle.abort()
  }, [maj])

  if (!stats) return null

  const basculer = () => {
    setOuvert(!ouvert)
    try {
      localStorage.setItem(CLE, ouvert ? '0' : '1')
    } catch {
      return
    }
  }

  const { objectif_semaine: objectif, envoyees_semaine: envoyees } = stats
  const marche = ceQuiMarche(stats)

  return (
    <Card className="tableau-de-bord" aria-labelledby="tableau-titre">
      <div className="tableau-de-bord__entete">
        <h2 id="tableau-titre" className="tableau-de-bord__titre">
          Tableau de bord
        </h2>
        <Button
          small
          variant="tertiary"
          aria-expanded={ouvert}
          aria-controls="tableau-corps"
          onClick={basculer}
        >
          {ouvert ? 'Replier' : 'Afficher'}
        </Button>
      </div>
      {ouvert && (
        <div id="tableau-corps" className="tableau-de-bord__corps">
          <div className="tableau-de-bord__bloc">
            <label className="tableau-de-bord__objectif" htmlFor="objectif-semaine">
              <span className="tableau-de-bord__gros">
                {envoyees} sur {pluriel(objectif, 'candidature')}
              </span>
              <span className="texte-secondaire">cette semaine</span>
            </label>
            {objectif > 0 && (
              <progress id="objectif-semaine" className="tableau-de-bord__progression" value={Math.min(envoyees, objectif)} max={objectif} />
            )}
            <ul className="tableau-de-bord__chiffres liste-reset">
              <li>
                {stats.jours_restants == null ? (
                  <a href="#/parametres">Choisir ma date de début</a>
                ) : (
                  <>
                    <strong>{stats.jours_restants}</strong> j avant le début visé
                  </>
                )}
              </li>
              <li>
                <strong>{stats.taux_reponse == null ? '–' : `${Math.round(stats.taux_reponse)} %`}</strong> de réponses
              </li>
              <li>
                <strong>{stats.delai_reponse_jours == null ? '–' : `${Math.round(stats.delai_reponse_jours)} j`}</strong> de délai moyen
              </li>
              <li>
                <strong>{stats.total_entretiens}</strong> entretien{stats.total_entretiens > 1 ? 's' : ''}
              </li>
              <li>
                <strong>{stats.a_relancer}</strong> à relancer
              </li>
            </ul>
          </div>
          <div className="tableau-de-bord__bloc">
            <GraphiqueSemaines semaines={stats.semaines} />
          </div>
          <div className="tableau-de-bord__bloc">
            <h3 className="tableau-de-bord__sous-titre">Ce qui marche</h3>
            {marche.length ? (
              <ul className="liste-reset">
                {marche.map((ligne) => (
                  <li key={ligne}>{ligne}</li>
                ))}
              </ul>
            ) : (
              <p className="texte-secondaire">
                {stats.total_envoyees < SEUIL_COMPARAISON
                  ? 'Encore trop peu de candidatures pour comparer'
                  : 'Pas encore de comparaison possible'}
              </p>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
