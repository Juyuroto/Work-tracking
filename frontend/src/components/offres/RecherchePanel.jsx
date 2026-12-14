import { useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import Dialog from '../Dialog'
import Field from '../Field'
import { api } from '../../services/api'
import { dateRelative, libelleType } from '../../utils/format'
import '../../styles/RecherchePanel.css'

function ilYa(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (Number.isNaN(minutes)) return ''
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  if (minutes < 1440) return `il y a ${Math.round(minutes / 60)} h`
  return dateRelative(iso)
}

function RechercheDialog({ recherche, onClose, onSaved }) {
  const [valeurs, setValeurs] = useState({
    domaine: recherche.domaine,
    type: recherche.type,
    lieux: recherche.lieux,
    mots_cles: recherche.mots_cles,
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
      onSaved(await api.saveRecherche(valeurs))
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
        <Field label="Domaine" data-autofocus maxLength={200} hint="L'agent ne cherche rien sans domaine." {...champ('domaine')} />
        <Field as="select" label="Type" {...champ('type')}>
          <option value="stage">Stage</option>
          <option value="alternance">Alternance</option>
          <option value="les_deux">Stage ou alternance</option>
        </Field>
        <Field label="Lieux" maxLength={500} hint="Séparés par des virgules." {...champ('lieux')} />
        <Field label="Mots-clés" maxLength={500} hint="Séparés par des virgules." {...champ('mots_cles')} />
        {erreur && (
          <p className="field__error" role="alert">
            {erreur}
          </p>
        )}
      </form>
    </Dialog>
  )
}

export default function RecherchePanel({ recherche, lancement, onLancer, onSaved, onMessage }) {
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
        <Button icon="eclair" disabled={!domaine || enAttente || lancement} onClick={onLancer}>
          {enAttente ? 'Recherche demandée…' : 'Lancer une recherche'}
        </Button>
        {passe && (
          <p className={`recherche-panel__passe${passe.statut === 'erreur' ? ' recherche-panel__passe--erreur' : ' texte-secondaire'}`}>
            Dernière recherche {ilYa(passe.le)} · {passe.ajoutees} nouvelle{passe.ajoutees > 1 ? 's' : ''} offre{passe.ajoutees > 1 ? 's' : ''}
            {passe.resume && <span className="recherche-panel__resume">{passe.resume}</span>}
          </p>
        )}
      </div>
      {edition && <RechercheDialog recherche={recherche} onClose={() => setEdition(false)} onSaved={sauvegardee} />}
    </Card>
  )
}
