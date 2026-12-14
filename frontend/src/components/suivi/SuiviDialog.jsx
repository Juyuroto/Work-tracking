import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import Button from '../Button'
import Dialog from '../Dialog'
import Icon from '../Icon'
import { dateRelative } from '../../utils/format'
import { libelleAction } from './colonnes'
import '../../styles/SuiviDialog.css'

const ICONES = {
  brouillon: 'crayon',
  envoi: 'envoyer',
  relance: 'envoyer',
  reponse: 'mail',
  entretien: 'contacts',
  terminee: 'coche',
}

const TYPES_DETAILLES = new Set(['envoi', 'envoyee', 'relance', 'reponse'])

const quand = (iso) => {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  const heure = t.toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' })
  return `${dateRelative(iso)} à ${heure}`
}

function construireFrise(detail) {
  const items = [
    ...detail.evenements
      .filter((e) => !TYPES_DETAILLES.has(e.type))
      .map((e) => ({ le: e.le, type: e.type, cle: `e-${e.le}-${e.type}`, texte: e.texte })),
    ...detail.envois.map((e) => ({
      le: e.le,
      type: e.relance ? 'relance' : 'envoi',
      cle: `m-${e.message_id || e.le}`,
      envoi: e,
    })),
    ...detail.reponses.map((r) => ({ le: r.le, type: 'reponse', cle: `r-${r.le}-${r.de}`, reponse: r })),
  ]
  return items.sort((a, b) => Date.parse(b.le) - Date.parse(a.le))
}

function Corps({ texte }) {
  return (
    <details className="suivi-dialog__details">
      <summary>Voir le message</summary>
      <pre className="suivi-dialog__corps">{texte}</pre>
    </details>
  )
}

function Element({ item }) {
  const { envoi, reponse } = item
  let titre = item.texte
  if (envoi) titre = envoi.relance ? 'Relance envoyée' : 'Candidature envoyée'
  if (reponse) titre = 'Réponse reçue'
  return (
    <li className={`suivi-dialog__item suivi-dialog__item--${item.type}`}>
      <span className="suivi-dialog__puce">
        <Icon name={ICONES[item.type] ?? 'etincelle'} size="sm" />
      </span>
      <div className="suivi-dialog__bloc">
        <p className="suivi-dialog__titre">
          {titre}
          {reponse && !reponse.vue && <span className="badge badge--alerte">Non lue</span>}
          {reponse?.automatique && <span className="badge badge--accent">Automatique</span>}
        </p>
        <p className="suivi-dialog__date texte-secondaire">{quand(item.le)}</p>
        {envoi && (
          <>
            <p className="suivi-dialog__meta">
              <span className="texte-secondaire">À :</span> {envoi.a}
            </p>
            <p className="suivi-dialog__meta">
              <span className="texte-secondaire">Objet :</span> {envoi.objet}
            </p>
            {envoi.corps && <Corps texte={envoi.corps} />}
          </>
        )}
        {reponse && (
          <>
            <p className="suivi-dialog__meta">
              <span className="texte-secondaire">De :</span> {reponse.de}
            </p>
            <p className="suivi-dialog__meta">
              <span className="texte-secondaire">Objet :</span> {reponse.objet}
            </p>
            {reponse.extrait && <p className="suivi-dialog__extrait">{reponse.extrait}</p>}
          </>
        )}
      </div>
    </li>
  )
}

export default function SuiviDialog({ candidature, onClose, onVues, onSupprimer }) {
  const { offre } = candidature
  const [detail, setDetail] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const controle = new AbortController()
    ;(async () => {
      try {
        const data = await api.fetchCandidature(offre.id, controle.signal)
        setDetail(data)
        if (data.reponses_non_lues > 0) {
          await api.marquerReponsesVues(offre.id)
          onVues()
        }
      } catch (e) {
        if (e.name !== 'AbortError') setErreur(e.message)
      }
    })()
    return () => controle.abort()
  }, [offre.id, onVues])

  const frise = detail ? construireFrise(detail) : []

  return (
    <Dialog
      large
      title={`${offre.entreprise} · ${offre.titre}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="tertiary" danger icon="poubelle" onClick={onSupprimer}>
            Supprimer
          </Button>
          {offre.url && (
            <Button variant="tertiary" icon="externe" href={offre.url} externe>
              Voir l’annonce
            </Button>
          )}
          <Button href={`#/candidature/${offre.id}`} onClick={onClose}>
            {libelleAction(candidature.etape)}
          </Button>
        </>
      }
    >
      {erreur && (
        <p className="suivi-dialog__erreur" role="alert">
          {erreur}
        </p>
      )}
      {!detail && !erreur && <p className="texte-secondaire">Chargement de la frise…</p>}
      {detail && !frise.length && <p className="texte-secondaire">Aucun événement pour le moment.</p>}
      {frise.length > 0 && (
        <ol className="suivi-dialog__frise liste-reset" aria-label="Historique de la candidature">
          {frise.map((item) => (
            <Element key={item.cle} item={item} />
          ))}
        </ol>
      )}
    </Dialog>
  )
}
