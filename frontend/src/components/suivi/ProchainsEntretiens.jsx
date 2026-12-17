import { useEffect, useState } from 'react'
import { api, fichiers } from '../../services/api'
import Button from '../Button'
import Card from '../Card'
import { dateEntretien, libelleTypeEntretien, lienSur } from '../../utils/suivi'
import '../../styles/ProchainsEntretiens.css'

const MAX = 3

export default function ProchainsEntretiens({ maj }) {
  const [entretiens, setEntretiens] = useState([])

  useEffect(() => {
    const controle = new AbortController()
    api
      .fetchEntretiensAVenir(controle.signal)
      .then(setEntretiens)
      .catch(() => {})
    return () => controle.abort()
  }, [maj])

  if (!entretiens.length) return null

  return (
    <Card className="prochains-entretiens" aria-labelledby="entretiens-titre">
      <h2 id="entretiens-titre" className="prochains-entretiens__titre">
        Prochains entretiens
      </h2>
      <ul className="prochains-entretiens__liste liste-reset">
        {entretiens.slice(0, MAX).map((e) => {
          const lien = lienSur(e.lien)
          const nom = e.offre.entreprise
          return (
            <li key={e.id} className="prochains-entretiens__ligne">
              <span className="prochains-entretiens__quand">
                <strong>{dateEntretien(e.le)}</strong>
                <span className="texte-secondaire">
                  {e.offre.entreprise} · {libelleTypeEntretien(e.type)}
                </span>
              </span>
              <span className="prochains-entretiens__actions">
                {lien && (
                  <Button small icon="visio" href={lien} externe aria-label={`Rejoindre : ${nom} (nouvel onglet)`}>
                    Rejoindre
                  </Button>
                )}
                <Button small variant="secondary" href={`#/candidature/${e.offre.id}`} aria-label={`Candidature : ${e.offre.titre}, ${nom}`}>
                  Candidature
                </Button>
                <Button
                  small
                  variant="tertiary"
                  icon="calendrier"
                  href={fichiers.agendaIcs(e.offre.id, e.id)}
                  download
                  aria-label={`Ajouter à l’agenda : ${nom}`}
                >
                  Agenda
                </Button>
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
