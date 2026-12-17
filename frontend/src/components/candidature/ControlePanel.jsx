import { useCallback, useEffect, useState } from 'react'
import Button from '../Button'
import EtatTache from '../EtatTache'
import Icon from '../Icon'
import { api } from '../../services/api'
import { problemesAffiches } from '../../utils/controle'
import useTache from '../../utils/useTache'
import '../../styles/ControlePanel.css'

const OU = { lettre: 'Lettre', cv: 'CV', mail: 'Mail' }

export const bloquants = (controle) => problemesAffiches(controle).filter((p) => p.gravite === 'bloquant')

export const controleAJour = (controle, courant, lettreMajLe) => {
  const pour = controle?.pour
  return (
    Boolean(pour) &&
    pour.a === courant.a &&
    pour.objet === courant.objet &&
    pour.corps === courant.corps &&
    pour.cv === courant.cv &&
    (pour.lettre_maj_le ?? null) === (lettreMajLe ?? null)
  )
}

export function useControle(offreId) {
  const [controle, setControle] = useState(null)
  const [erreurDemande, setErreurDemande] = useState('')

  const recharger = useCallback(
    () =>
      api
        .fetchControle(offreId)
        .then(setControle)
        .catch(() => {}),
    [offreId],
  )

  const suivi = useTache('controle', offreId, recharger)

  useEffect(() => {
    setControle(null)
    setErreurDemande('')
    recharger()
  }, [recharger])

  const controler = async (demande) => {
    setErreurDemande('')
    try {
      setControle(await api.demanderControle(offreId, demande))
      await suivi.recharger()
      return true
    } catch (e) {
      setErreurDemande(e.message || 'Le contrôle a échoué.')
      return false
    }
  }

  return {
    controle,
    occupe: suivi.active,
    tache: suivi.tache,
    erreur: erreurDemande || suivi.erreur,
    annuler: suivi.annuler,
    controler,
  }
}

function Probleme({ probleme }) {
  const bloquant = probleme.gravite === 'bloquant'
  return (
    <li className="controle-panel__probleme">
      <p className="controle-panel__entete">
        <span className={`badge ${bloquant ? 'controle-panel__bloquant' : 'badge--alerte'}`}>{bloquant ? 'Bloquant' : 'À vérifier'}</span>
        <strong>{OU[probleme.ou] ?? probleme.ou}</strong>
      </p>
      {probleme.extrait && <blockquote className="controle-panel__extrait">{probleme.extrait}</blockquote>}
      <p>{probleme.probleme}</p>
      {probleme.correction && (
        <p className="texte-secondaire">
          <strong>Correction :</strong> {probleme.correction}
        </p>
      )}
    </li>
  )
}

export default function ControlePanel({ controle, aJour, occupe, tache, erreur, desactive, onControler, onAnnuler }) {
  const problemes = problemesAffiches(controle).sort(
    (x, y) => Number(y.gravite === 'bloquant') - Number(x.gravite === 'bloquant'),
  )
  const termine = controle?.statut === 'ok'
  const echec = controle?.statut === 'erreur'

  return (
    <section className="controle-panel" aria-labelledby="controle-panel-titre">
      <div className="controle-panel__haut">
        <h3 id="controle-panel-titre" className="controle-panel__titre">
          Contrôle
        </h3>
        <Button variant="secondary" small icon="bouclier" disabled={occupe || desactive} onClick={onControler}>
          Contrôler la candidature
        </Button>
      </div>

      <div aria-live="polite" className="controle-panel__live">
        <EtatTache tache={tache} erreur={erreur} libelle="Claude relit ta candidature…" onAnnuler={onAnnuler} onReessayer={onControler} />
        {!occupe && termine && !aJour && (
          <p className="controle-panel__perime">À refaire : tu as modifié la candidature depuis.</p>
        )}
        {!occupe && termine && aJour && problemes.length === 0 && (
          <p className="controle-panel__ok">
            <Icon name="coche" size="sm" />
            <span>Rien à signaler</span>
          </p>
        )}
        {!occupe && echec && !erreur && (
          <p className="controle-panel__perime">{controle.erreur || 'Le contrôle a échoué.'} Tu peux envoyer sans contrôle.</p>
        )}
      </div>

      {problemes.length > 0 && (
        <ul className="liste-reset controle-panel__liste">
          {problemes.map((p, i) => (
            <Probleme key={`${p.ou}-${i}`} probleme={p} />
          ))}
        </ul>
      )}
    </section>
  )
}
