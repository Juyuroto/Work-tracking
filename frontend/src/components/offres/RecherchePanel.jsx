import { useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import Dialog from '../Dialog'
import Field from '../Field'
import DomainesField from './DomainesField'
import { api } from '../../services/api'
import { dateRelative, libelleType, passeEnCours } from '../../utils/format'
import '../../styles/RecherchePanel.css'

function ilYa(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (Number.isNaN(minutes)) return ''
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  if (minutes < 1440) return `il y a ${Math.round(minutes / 60)} h`
  return dateRelative(iso)
}

const INTERVALLES = [
  [0, 'Jamais (seulement à la demande)'],
  [3, 'Toutes les 3 h'],
  [6, 'Toutes les 6 h'],
  [8, 'Toutes les 8 h'],
  [12, 'Toutes les 12 h'],
  [24, 'Une fois par jour'],
  [48, 'Tous les 2 jours'],
]

const libelleIntervalle = (heures) => INTERVALLES.find(([h]) => h === heures)?.[1] ?? `Toutes les ${heures}\u00a0h`

const JOUR_MS = 86_400_000

const debutJour = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

function prochaine(depart, heures) {
  const date = new Date(new Date(depart).getTime() + heures * 3_600_000)
  if (Number.isNaN(date.getTime())) return ''
  const maintenant = new Date()
  if (date <= maintenant) return "prochaine d'ici quelques minutes"
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0')
  const ecart = Math.round((debutJour(date) - debutJour(maintenant)) / JOUR_MS)
  if (ecart === 0) return `prochaine ${heure}`
  if (ecart === 1) return `prochaine demain ${heure}`
  const jour = date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
  return `prochaine le ${jour} ${heure}`
}

function RechercheDialog({ recherche, onClose, onSaved }) {
  const [valeurs, setValeurs] = useState({
    domaine: recherche.domaine,
    type: recherche.type,
    lieux: recherche.lieux,
    mots_cles: recherche.mots_cles,
    intervalle_heures: String(recherche.intervalle_heures ?? 8),
  })
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const champ = (nom) => ({
    value: valeurs[nom],
    onChange: (e) => setValeurs((v) => ({ ...v, [nom]: e.target.value })),
  })

  const envoyer = async (e) => {
    e.preventDefault()
    setEnvoi(true)
    setErreur('')
    try {
      onSaved(await api.saveRecherche({ ...valeurs, intervalle_heures: Number(valeurs.intervalle_heures) }))
    } catch (err) {
      setErreur(err.message)
      setEnvoi(false)
    }
  }

  return (
    <Dialog
      title="Ma recherche"
      onClose={onClose}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="recherche-form" disabled={envoi}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="recherche-form" className="recherche-form" onSubmit={envoyer}>
        <DomainesField value={valeurs.domaine} onChange={(domaine) => setValeurs((v) => ({ ...v, domaine }))} />
        <Field as="select" label="Type" {...champ('type')}>
          <option value="stage">Stage</option>
          <option value="alternance">Alternance</option>
          <option value="les_deux">Stage ou alternance</option>
        </Field>
        <Field label="Lieux" maxLength={500} hint="Séparés par des virgules." {...champ('lieux')} />
        <Field label="Mots-clés" maxLength={500} hint="Séparés par des virgules." {...champ('mots_cles')} />
        <Field as="select" label="Recherche automatique" {...champ('intervalle_heures')}>
          {!INTERVALLES.some(([h]) => String(h) === valeurs.intervalle_heures) && (
            <option value={valeurs.intervalle_heures}>{libelleIntervalle(Number(valeurs.intervalle_heures))}</option>
          )}
          {INTERVALLES.map(([heures, libelle]) => (
            <option key={heures} value={String(heures)}>
              {libelle}
            </option>
          ))}
        </Field>
        {erreur && (
          <p className="field__error" role="alert">
            {erreur}
          </p>
        )}
      </form>
    </Dialog>
  )
}

export default function RecherchePanel({ recherche, lancement, onLancer, onAnnuler, onSaved, onMessage }) {
  const [edition, setEdition] = useState(false)

  if (!recherche) {
    return (
      <Card sansMarge className="recherche-panel">
        <div className="recherche-panel__bandeau" />
        <div className="recherche-panel__corps">
          <h2>Ma recherche</h2>
          <p className="texte-secondaire">Chargement…</p>
        </div>
      </Card>
    )
  }

  const { domaine, type, lieux, mots_cles: motsCles, demande_en_attente: enAttente, derniere_passe: passe } = recherche
  const enCours = passeEnCours(recherche)
  const annulation = enCours && recherche.annulation_demandee
  const intervalle = recherche.intervalle_heures ?? 8
  const depart = [passe?.le, recherche.passe_prise_le].filter(Boolean).sort().at(-1)
  const suite = domaine && intervalle > 0 && depart ? prochaine(depart, intervalle) : ''

  const sauvegardee = (maj) => {
    onSaved(maj)
    setEdition(false)
    onMessage('Recherche enregistrée.')
  }

  return (
    <Card sansMarge className="recherche-panel">
      <div className="recherche-panel__bandeau" />
      <div className="recherche-panel__corps">
        <h2 className="recherche-panel__domaine">{domaine || 'Ma recherche'}</h2>
        {!domaine && <p className="texte-secondaire">Renseigne ton domaine : l'agent ne cherche rien sans lui.</p>}
        <dl className="recherche-panel__infos">
          <dt className="visually-hidden">Type</dt>
          <dd>{libelleType(type)}</dd>
          {lieux && (
            <>
              <dt className="visually-hidden">Lieux</dt>
              <dd className="texte-secondaire">{lieux}</dd>
            </>
          )}
          {motsCles && (
            <>
              <dt className="visually-hidden">Mots-clés</dt>
              <dd className="texte-secondaire">{motsCles}</dd>
            </>
          )}
        </dl>
        <Button variant="secondary" small icon="crayon" onClick={() => setEdition(true)}>
          Modifier
        </Button>
      </div>
      <div className="recherche-panel__lancer">
        <Button icon="eclair" disabled={!domaine || enAttente || enCours || lancement} onClick={onLancer}>
          {enCours ? 'Recherche en cours…' : enAttente ? 'Recherche demandée…' : 'Lancer une recherche'}
        </Button>
        {(enAttente || enCours) && (
          <Button variant="secondary" disabled={annulation} onClick={onAnnuler}>
            {annulation ? 'Annulation…' : 'Annuler'}
          </Button>
        )}
        <p className="recherche-panel__auto texte-secondaire">
          Auto : {intervalle > 0 ? libelleIntervalle(intervalle).toLowerCase() : 'désactivée'}
          {suite && ` · ${suite}`}
        </p>
        {passe && (
          <>
            <p className={`recherche-panel__passe${passe.statut === 'erreur' ? ' recherche-panel__passe--erreur' : ' texte-secondaire'}`}>
              Dernière recherche {ilYa(passe.le)} · {passe.ajoutees} nouvelle{passe.ajoutees > 1 ? 's' : ''} offre{passe.ajoutees > 1 ? 's' : ''}
            </p>
            {passe.resume && (
              <details className="recherche-panel__details texte-secondaire">
                <summary>Voir le résumé</summary>
                <p className="recherche-panel__resume">{passe.resume}</p>
              </details>
            )}
          </>
        )}
      </div>
      {edition && <RechercheDialog recherche={recherche} onClose={() => setEdition(false)} onSaved={sauvegardee} />}
    </Card>
  )
}
