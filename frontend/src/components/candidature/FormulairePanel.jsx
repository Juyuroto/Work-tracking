import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, urlCaptureFormulaire } from '../../services/api'
import BoutonAnnuler from '../BoutonAnnuler'
import Button from '../Button'
import Card from '../Card'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Field from '../Field'
import Icon from '../Icon'
import '../../styles/FormulairePanel.css'

const SCRUTES = ['a_preparer', 'en_preparation', 'en_envoi']
const POLLING_MS = 4000
const ATTENTE_LONGUE_MS = 10 * 60_000
const DELAI_SAUVEGARDE = 800
const FICHIERS = [
  ['', 'Aucun'],
  ['cv', 'CV adapté'],
  ['lettre', 'Lettre adaptée'],
]
const TYPES_INPUT = { texte: 'text', email: 'email', tel: 'tel', nombre: 'number', date: 'date' }

const etapeDe = (c) => (Number.isInteger(c.etape) && c.etape > 0 ? c.etape : 1)

const vide = (c, v) => (c.type === 'fichier' ? !v : c.type === 'case' ? v !== true : v === null || v === undefined || v === '')

function dateLongue(iso) {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function texteLu(c, v) {
  if (c.type === 'case') return v === true ? 'Oui' : 'Non'
  return v === null || v === undefined ? '' : String(v)
}

function Copier({ champ, texte }) {
  const [copie, setCopie] = useState(false)
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(true)
      setTimeout(() => setCopie(false), 2000)
    } catch {
      setCopie(false)
    }
  }
  return (
    <Button variant="secondary" small onClick={copier} aria-label={`Copier : ${champ.label}`}>
      {copie ? 'Copié' : 'Copier'}
    </Button>
  )
}

function ChampEdition({ champ, valeur, rouge, onChange }) {
  const noteId = `formulaire-note-${champ.id}`
  const commun = {
    label: champ.label,
    required: champ.requis,
    className: rouge ? 'formulaire-champ formulaire-champ--rouge' : 'formulaire-champ',
    ...(rouge && { 'aria-invalid': true }),
  }
  const note = rouge && champ.note ? champ.note : undefined

  if (champ.type === 'zone') {
    return <Field as="textarea" rows={4} {...commun} hint={note} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
  if (champ.type === 'choix') {
    return (
      <Field as="select" {...commun} hint={note} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choisir…</option>
        {champ.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Field>
    )
  }
  if (champ.type === 'fichier') {
    return (
      <Field as="select" {...commun} hint={note} value={valeur ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        {FICHIERS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Field>
    )
  }
  if (champ.type === 'radio') {
    return (
      <fieldset className={`formulaire-radio${rouge ? ' formulaire-champ--rouge' : ''}`}>
        <legend className="formulaire-radio__legende">
          {champ.label}
          {champ.requis && <span aria-hidden="true"> *</span>}
        </legend>
        {champ.options.map((o) => (
          <label key={o} className="formulaire-option">
            <input type="radio" name={`formulaire-${champ.id}`} checked={valeur === o} onChange={() => onChange(o)} />
            {o}
          </label>
        ))}
        {note && <p className="field__hint">{note}</p>}
      </fieldset>
    )
  }
  if (champ.type === 'case') {
    return (
      <div className={`formulaire-case${rouge ? ' formulaire-champ--rouge' : ''}`}>
        <label className="formulaire-option">
          <input
            type="checkbox"
            checked={valeur === true}
            aria-describedby={note ? noteId : undefined}
            onChange={(e) => onChange(e.target.checked)}
          />
          {champ.label}
          {champ.requis && <span aria-hidden="true"> *</span>}
        </label>
        {note && (
          <p id={noteId} className="field__hint">
            {note}
          </p>
        )}
      </div>
    )
  }
  return (
    <Field
      type={TYPES_INPUT[champ.type] ?? 'text'}
      {...commun}
      hint={note}
      value={valeur ?? ''}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export default function FormulairePanel({ offre }) {
  const id = offre.id
  const [data, setData] = useState(null)
  const [saisie, setSaisie] = useState({})
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [confirmer, setConfirmer] = useState(false)
  const [refus, setRefus] = useState('')
  const [forcer, setForcer] = useState(false)
  const [agrandir, setAgrandir] = useState(false)
  const [sauvegarde, setSauvegarde] = useState('')
  const timer = useRef(null)
  const enAttente = useRef(false)
  const courant = useRef({})
  const derniereMaj = useRef(null)

  const statut = data?.statut ?? 'aucun'
  const champs = data?.champs ?? []

  const charger = useCallback(
    () =>
      api
        .fetchFormulaire(id)
        .then((d) => {
          derniereMaj.current = d?.maj_le ?? null
          setData(d)
          return d
        })
        .catch((e) => setErreur(e.message || 'Impossible de charger le formulaire.')),
    [id],
  )

  useEffect(() => {
    setData(null)
    setSaisie({})
    setErreur('')
    setRefus('')
    setForcer(false)
    setSauvegarde('')
    charger()
  }, [charger])

  useEffect(() => {
    if (!SCRUTES.includes(statut)) return undefined
    const minuteur = setInterval(charger, POLLING_MS)
    return () => clearInterval(minuteur)
  }, [statut, charger])

  const valeurDe = (c) => (c.id in saisie ? saisie[c.id] : c.type === 'fichier' ? c.fichier : c.valeur)
  const rouge = (c) => c.a_completer || (c.requis && vide(c, valeurDe(c)))
  const manquants = champs.filter(rouge)
  const etapes = [...new Set(champs.map(etapeDe))].sort((a, b) => a - b)

  useEffect(() => {
    courant.current = { id, champs, saisie }
  })

  const sauver = useCallback(() => {
    clearTimeout(timer.current)
    if (!enAttente.current) return Promise.resolve(true)
    enAttente.current = false
    const { id: cible, champs: liste, saisie: modifs } = courant.current
    const valeurs = {}
    const fichiers = {}
    for (const c of liste) {
      const v = c.id in modifs ? modifs[c.id] : c.type === 'fichier' ? c.fichier : c.valeur
      if (c.type === 'fichier') fichiers[c.id] = v || null
      else valeurs[c.id] = v
    }
    setSauvegarde('Enregistrement…')
    return api
      .saveChampsFormulaire(cible, { valeurs, fichiers })
      .then((d) => {
        if (courant.current.id !== cible) return true
        if (d?.champs) {
          derniereMaj.current = d.maj_le ?? derniereMaj.current
          setData(d)
        }
        setSauvegarde('Modifications enregistrées')
        return true
      })
      .catch((e) => {
        enAttente.current = true
        setSauvegarde(e.message || "Les modifications n'ont pas pu être enregistrées.")
        return false
      })
  }, [])

  useEffect(() => () => void sauver(), [sauver, id])

  const modifier = (cle, valeur) => {
    setSaisie((s) => ({ ...s, [cle]: valeur }))
    enAttente.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(sauver, DELAI_SAUVEGARDE)
  }

  const lancer = async (action) => {
    setOccupe(true)
    setErreur('')
    try {
      await action()
      await charger()
    } catch (e) {
      setErreur(e.message || 'Action impossible pour le moment.')
    } finally {
      setOccupe(false)
    }
  }

  const valider = async () => {
    const avecForce = forcer
    setConfirmer(false)
    setForcer(false)
    setOccupe(true)
    setErreur('')
    setRefus('')
    try {
      if (!(await sauver())) {
        setErreur("Les modifications n'ont pas pu être enregistrées : réessaie avant de valider.")
        return
      }
      await api.validerFormulaire(id, derniereMaj.current, avecForce)
      await charger()
    } catch (e) {
      if (e.status === 409 && e.message.startsWith('Contrôle')) {
        setRefus(e.message)
      } else if (e.status === 409) {
        setSaisie({})
        await charger()
        setErreur('Le formulaire a changé : relis-le avant de valider.')
      } else {
        setErreur(e.message || 'Action impossible pour le moment.')
      }
    } finally {
      setOccupe(false)
    }
  }

  const annonces = {
    a_preparer: 'Claude prépare le formulaire',
    en_preparation: 'Claude prépare le formulaire',
    a_valider: 'Le formulaire est prêt, à valider',
    en_envoi: 'Claude envoie le formulaire',
    envoye: 'Formulaire envoyé',
    a_verifier: 'Envoi à vérifier',
    a_finir: 'Formulaire à finir à la main',
    erreur: 'La préparation du formulaire a échoué',
  }

  const site = data?.site || 'le site'
  const majLe = data?.maj_le
  const urls = useMemo(
    () => ({ preparation: urlCaptureFormulaire(id, 'preparation'), envoi: urlCaptureFormulaire(id, 'envoi') }),
    [id, majLe],
  )
  const capture = (type) => urls[type]

  const preparer = (
    <Button variant="secondary" disabled={occupe} onClick={() => lancer(() => api.preparerFormulaire(id))}>
      Préparer le formulaire du site
    </Button>
  )

  let contenu
  if (!data && !erreur) {
    contenu = <p className="texte-secondaire">Chargement du formulaire…</p>
  } else if (statut === 'aucun' || statut === 'annule') {
    contenu = (
      <>
        <p className="texte-secondaire">
          Claude remplit le formulaire de candidature du site sans l'envoyer. Tu vérifies, tu corriges, puis tu valides.
        </p>
        {preparer}
      </>
    )
  } else if (statut === 'a_preparer' || statut === 'en_preparation') {
    contenu = (
      <>
        <div className="formulaire-panel__attente">
          <span className="formulaire-panel__indicateur" aria-hidden="true" />
          <p>Claude prépare le formulaire…</p>
          <BoutonAnnuler
            label="Annuler la préparation du formulaire"
            action={async () => {
              await api.annulerFormulaire(id)
              await charger()
            }}
            onErreur={setErreur}
          />
        </div>
        {statut === 'a_preparer' && Date.now() - Date.parse(data.demandee_le) > ATTENTE_LONGUE_MS && (
          <p className="texte-secondaire">C'est long : le service des formulaires ne tourne peut-être pas sur le serveur.</p>
        )}
      </>
    )
  } else if (statut === 'a_valider') {
    contenu = (
      <>
        <p className="texte-secondaire">
          Ta candidature ne part qu'à ton clic sur « Valider et envoyer ». Sur un portail en plusieurs étapes, tes réponses
          peuvent déjà être enregistrées en brouillon sur le site.
        </p>
        {data.raison?.trim() && (
          <p className="formulaire-panel__info" role="status" aria-live="polite">
            <span>{data.raison}</span>
          </p>
        )}
        {data.capture && (
          <button type="button" className="formulaire-panel__miniature" onClick={() => setAgrandir(true)}>
            <img src={capture('preparation')} alt={`Capture du formulaire prérempli sur ${site}`} loading="lazy" />
            <span className="formulaire-panel__agrandir">Agrandir la capture</span>
          </button>
        )}
        <form
          className="formulaire-panel__form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!manquants.length) setConfirmer(true)
          }}
        >
          <fieldset className="formulaire-panel__champs">
            <legend className="visually-hidden">Champs du formulaire</legend>
            {etapes.length > 1 && <p className="formulaire-panel__etapes">{etapes.length} étapes</p>}
            {etapes.map((n) => {
              const liste = champs.filter((c) => etapeDe(c) === n).map((c) => (
                <ChampEdition key={c.id} champ={c} valeur={valeurDe(c)} rouge={rouge(c)} onChange={(v) => modifier(c.id, v)} />
              ))
              return etapes.length > 1 ? (
                <div key={n} className="formulaire-panel__etape">
                  <h3 className="formulaire-panel__etape-titre">Étape {n}</h3>
                  {liste}
                </div>
              ) : (
                liste
              )
            })}
          </fieldset>
          {manquants.length > 0 && (
            <p className="texte-secondaire">À compléter : {manquants.map((c) => c.label).join(', ')}.</p>
          )}
          <p className="formulaire-panel__sauvegarde" aria-live="polite">
            {sauvegarde}
          </p>
          <Button type="submit" icon="envoyer" disabled={manquants.length > 0 || occupe}>
            Valider et envoyer
          </Button>
          {refus && (
            <Button
              variant="secondary"
              disabled={occupe}
              onClick={() => {
                setForcer(true)
                setConfirmer(true)
              }}
            >
              Envoyer quand même
            </Button>
          )}
        </form>
        <div className="formulaire-panel__actions">
          <Button variant="secondary" small disabled={occupe} onClick={() => lancer(() => api.preparerFormulaire(id))}>
            Refaire la préparation
          </Button>
          {data.url && (
            <Button variant="tertiary" small href={data.url} externe icon="externe">
              Je le fais moi-même
            </Button>
          )}
        </div>
      </>
    )
  } else if (statut === 'en_envoi') {
    contenu = (
      <div className="formulaire-panel__attente">
        <span className="formulaire-panel__indicateur" aria-hidden="true" />
        <p>Claude envoie le formulaire…</p>
      </div>
    )
  } else if (statut === 'envoye') {
    contenu = (
      <>
        <p className="formulaire-panel__succes">
          <Icon name="coche" />
          <span>
            Envoyé sur {site} {data.envoye_le ? `le ${dateLongue(data.envoye_le)}` : ''}
          </span>
        </p>
        {data.capture_envoi && (
          <img
            className="formulaire-panel__capture"
            src={capture('envoi')}
            alt={`Capture de la confirmation d'envoi sur ${site}`}
            loading="lazy"
          />
        )}
      </>
    )
  } else if (statut === 'a_verifier') {
    contenu = (
      <>
        <p className="formulaire-panel__alerte">
          <Icon name="croix" size="sm" />
          <span>{data.raison || "L'envoi est à vérifier : le site n'a pas confirmé la candidature."}</span>
        </p>
        {data.capture_envoi && (
          <img
            className="formulaire-panel__capture"
            src={capture('envoi')}
            alt={`Capture de la page après l'envoi sur ${site}`}
            loading="lazy"
          />
        )}
      </>
    )
  } else if (statut === 'a_finir') {
    contenu = (
      <>
        <p className="formulaire-panel__neutre">{data.raison || 'Ce formulaire est à finir à la main.'}</p>
        <div className="formulaire-panel__actions">
          {data.url && (
            <Button variant="secondary" href={data.url} externe icon="externe">
              Ouvrir le formulaire
            </Button>
          )}
          <Button variant="secondary" disabled={occupe} onClick={() => lancer(() => api.preparerFormulaire(id))}>
            Réessayer
          </Button>
        </div>
        {champs.length > 0 && (
          <dl className="formulaire-panel__reponses">
            {champs.map((c) => {
              const texte = c.type === 'fichier' ? FICHIERS.find(([v]) => v === (c.fichier ?? ''))?.[1] : texteLu(c, c.valeur)
              return (
                <div key={c.id} className="formulaire-panel__reponse">
                  <dt>{c.label}</dt>
                  <dd>{texte || '—'}</dd>
                  {c.type !== 'fichier' && texte && <Copier champ={c} texte={texte} />}
                </div>
              )
            })}
          </dl>
        )}
      </>
    )
  } else {
    contenu = (
      <>
        <p className="formulaire-panel__alerte">
          <Icon name="croix" size="sm" />
          <span>{data.raison || 'La préparation du formulaire a échoué.'}</span>
        </p>
        <Button variant="secondary" disabled={occupe} onClick={() => lancer(() => api.preparerFormulaire(id))}>
          Réessayer
        </Button>
      </>
    )
  }

  return (
    <Card className="formulaire-panel" aria-labelledby="formulaire-panel-titre">
      <h2 id="formulaire-panel-titre" className="candidature-section-titre">
        Formulaire du site
      </h2>
      <p className="visually-hidden" role="status" aria-live="polite">
        {annonces[statut] ?? ''}
      </p>
      {contenu}
      {erreur && (
        <p className="formulaire-panel__alerte" role="alert">
          <Icon name="croix" size="sm" />
          <span>{erreur}</span>
        </p>
      )}
      {confirmer && (
        <ConfirmDialog
          title="Envoyer le formulaire ?"
          text={`Claude va remplir et envoyer ce formulaire sur ${site}. Continuer ?`}
          confirmLabel="Valider et envoyer"
          danger={false}
          onCancel={() => {
            setConfirmer(false)
            setForcer(false)
          }}
          onConfirm={valider}
        />
      )}
      {agrandir && (
        <Dialog title="Capture du formulaire" large onClose={() => setAgrandir(false)}>
          <img
            className="formulaire-panel__capture"
            src={capture('preparation')}
            alt={`Capture du formulaire prérempli sur ${site}`}
          />
        </Dialog>
      )}
    </Card>
  )
}
