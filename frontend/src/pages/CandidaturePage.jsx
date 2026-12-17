import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import Button from '../components/Button'
import Card from '../components/Card'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import DocumentsPanel from '../components/candidature/DocumentsPanel'
import DemarchesPanel from '../components/candidature/DemarchesPanel'
import EntretiensPanel from '../components/candidature/EntretiensPanel'
import EnvoiPanel from '../components/candidature/EnvoiPanel'
import FormulairePanel from '../components/candidature/FormulairePanel'
import LettreLive from '../components/candidature/LettreLive'
import { api } from '../services/api'
import { LIBELLES_STATUT, libelleTeletravail, libelleType } from '../utils/format'
import '../styles/CandidaturePage.css'

const ECARTEES = ['ecartee', 'refusee']
const EN_COURS = ['demandee', 'en_cours']
const POLLING_MS = 1000

const normaliser = (texte) => (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function Etapes({ etapes }) {
  const courante = etapes.findIndex((e) => !e.fait)
  return (
    <ol className="liste-reset candidature-etapes" aria-label="Étapes de la candidature">
      {etapes.map((etape, i) => {
        const classes = ['candidature-etapes__item', etape.fait && 'is-fait', i === courante && 'is-courant']
        return (
          <li key={etape.libelle} className={classes.filter(Boolean).join(' ')} aria-current={i === courante ? 'step' : undefined}>
            <span className="candidature-etapes__pastille">
              {etape.fait ? <Icon name="coche" /> : i === 2 && i === courante && etape.actif ? <Icon name="etincelle" /> : i + 1}
            </span>
            <span className="candidature-etapes__libelle">
              {etape.libelle}
              <span className="visually-hidden">{etape.fait ? ' (terminée)' : i === courante ? ' (en cours)' : ' (à venir)'}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function OffreResume({ offre, onChanger }) {
  const lienValide = /^https?:\/\//i.test(offre.url)
  const meta = [offre.lieu, libelleType(offre.type), offre.teletravail && libelleTeletravail(offre.teletravail)]
    .filter(Boolean)
    .join(' · ')
  return (
    <Card className="candidature-offre">
      <div className="candidature-offre__entete">
        <Avatar nom={offre.entreprise} forme="carre" taille="lg" />
        <div className="candidature-offre__texte">
          <h2 className="candidature-offre__titre">{offre.titre}</h2>
          <p>{offre.entreprise}</p>
          <p className="texte-secondaire">{meta}</p>
        </div>
        <div className="candidature-offre__actions">
          {lienValide && (
            <Button variant="secondary" small href={offre.url} externe icon="externe">
              {offre.spontanee ? "Voir l'entreprise" : "Voir l'annonce"}
            </Button>
          )}
          <Button variant="tertiary" small onClick={onChanger}>
            Changer d'offre
          </Button>
        </div>
      </div>
      {offre.description && (
        <details className="candidature-offre__description">
          <summary>Description de l'offre</summary>
          <p>{offre.description}</p>
        </details>
      )}
    </Card>
  )
}

function ChoixOffre({ offres, courante, filtre, onChoisir }) {
  const [toutes, setToutes] = useState(false)
  const nbEcartees = offres.filter((o) => ECARTEES.includes(o.statut)).length

  const visibles = useMemo(() => {
    const terme = normaliser(filtre.trim())
    return offres.filter(
      (o) =>
        (toutes || !ECARTEES.includes(o.statut) || o.id === courante) &&
        (!terme || [o.titre, o.entreprise, o.lieu].some((v) => normaliser(v).includes(terme))),
    )
  }, [offres, filtre, toutes, courante])

  return (
    <Card className="candidature-choix" aria-labelledby="candidature-choix-titre">
      <div className="candidature-choix__entete">
        <h2 id="candidature-choix-titre" className="candidature-section-titre">
          Choisir l'offre
        </h2>
        {nbEcartees > 0 && (
          <label className="candidature-choix__toggle">
            <input type="checkbox" checked={toutes} onChange={(e) => setToutes(e.target.checked)} />
            Afficher les offres écartées ou refusées ({nbEcartees})
          </label>
        )}
      </div>
      {visibles.length ? (
        <ul className="liste-reset candidature-choix__liste">
          {visibles.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="candidature-choix__option"
                aria-pressed={o.id === courante}
                onClick={() => onChoisir(o.id)}
              >
                <Avatar nom={o.entreprise} forme="carre" />
                <span className="candidature-choix__texte">
                  <span className="candidature-choix__titre">{o.titre}</span>
                  <span className="texte-secondaire">{o.entreprise}</span>
                </span>
                <span className="candidature-choix__statut">{LIBELLES_STATUT[o.statut] ?? o.statut}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="texte-secondaire">Aucune offre ne correspond à votre recherche.</p>
      )}
    </Card>
  )
}

export default function CandidaturePage({ filtre = '', param = '' }) {
  const [profil, setProfil] = useState(null)
  const [offres, setOffres] = useState([])
  const [contacts, setContacts] = useState([])
  const [etat, setEtat] = useState('chargement')
  const [erreur, setErreur] = useState('')
  const [lettre, setLettre] = useState(null)
  const [erreurLettre, setErreurLettre] = useState('')
  const [candidature, setCandidature] = useState(null)
  const [changer, setChanger] = useState(false)
  const titreRef = useRef(null)

  const offreId = /^[0-9a-f]{32}$/.test(param) ? param : null
  const offre = offres.find((o) => o.id === offreId) ?? null
  const enCours = EN_COURS.includes(lettre?.statut)

  const charger = useCallback((signal) => {
    setEtat('chargement')
    Promise.all([api.fetchProfil(signal), api.fetchOffres(signal), api.fetchContacts(signal).catch((err) => {
      if (err.name === 'AbortError') throw err
      return []
    })])
      .then(([p, o, c]) => {
        setProfil(p)
        setOffres(o)
        setContacts(c)
        setEtat('pret')
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setErreur(err.message)
        setEtat('erreur')
      })
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    charger(controle.signal)
    return () => controle.abort()
  }, [charger])

  const chargerLettre = useCallback((id, signal) => {
    setErreurLettre('')
    return api
      .fetchLettre(id, signal)
      .then(setLettre)
      .catch((err) => {
        if (err.name !== 'AbortError') setErreurLettre(err.message)
      })
  }, [])

  const offrePresente = Boolean(offre)

  useEffect(() => {
    setLettre(null)
    if (!offrePresente) return undefined
    const controle = new AbortController()
    chargerLettre(offreId, controle.signal)
    return () => controle.abort()
  }, [offreId, offrePresente, chargerLettre])

  useEffect(() => {
    setCandidature(null)
    if (!offrePresente) return undefined
    const controle = new AbortController()
    api
      .fetchCandidature(offreId, controle.signal)
      .then(setCandidature)
      .catch(() => {})
    return () => controle.abort()
  }, [offreId, offrePresente])

  useEffect(() => {
    if (!enCours) return undefined
    const controle = new AbortController()
    const minuteur = setInterval(() => {
      api
        .fetchLettre(offreId, controle.signal)
        .then(setLettre)
        .catch(() => {})
    }, POLLING_MS)
    return () => {
      clearInterval(minuteur)
      controle.abort()
    }
  }, [enCours, offreId])

  const recharger = useCallback(() => {
    api.fetchOffres().then(setOffres).catch(() => {})
    api.fetchCandidature(offreId).then(setCandidature).catch(() => {})
    chargerLettre(offreId)
  }, [chargerLettre, offreId])

  const rechargerSuivi = useCallback(() => {
    api.fetchOffres().then(setOffres).catch(() => {})
    api.fetchCandidature(offreId).then(setCandidature).catch(() => {})
  }, [offreId])

  const choisir = (id) => {
    setChanger(false)
    window.location.hash = `#/candidature/${id}`
  }

  const etapes = [
    { libelle: 'Mes documents', fait: Boolean(profil?.cv_pdf || profil?.cv_modele?.trim() || profil?.lettre_modele?.trim()) },
    { libelle: 'Choisir l\'offre', fait: offrePresente },
    { libelle: 'Claude adapte', fait: lettre?.statut === 'prete' || Boolean(lettre?.envoyee_le), actif: enCours },
    { libelle: 'Envoyer', fait: Boolean(lettre?.envoyee_le) },
  ]

  if (etat === 'chargement') {
    return <p className="candidature-page__statut texte-secondaire">Chargement de la candidature…</p>
  }
  if (etat === 'erreur') {
    return (
      <Card className="candidature-page__erreur" role="alert">
        <p>{erreur}</p>
        <Button variant="secondary" onClick={() => charger()}>
          Réessayer
        </Button>
      </Card>
    )
  }

  const entretiensEnHaut = offre?.statut === 'entretien' || (candidature?.entretiens?.length ?? 0) > 0
  const panneauEntretiens = offre && lettre && (
    <EntretiensPanel
      key={`entretiens-${offre.id}`}
      offre={offre}
      candidature={candidature}
      envoyee={Boolean(lettre.envoyee_le)}
      onChange={rechargerSuivi}
    />
  )

  let centre
  if (!offres.length) {
    centre = (
      <Card>
        <EmptyState
          icon="offres"
          title="Aucune offre pour l'instant."
          action={<Button href="#/offres" icon="offres">Voir les offres</Button>}
        >
          Ajoutez ou trouvez une offre avant de préparer une candidature.
        </EmptyState>
      </Card>
    )
  } else {
    centre = (
      <>
        {offrePresente && !changer ? (
          <OffreResume offre={offre} onChanger={() => setChanger(true)} />
        ) : (
          <ChoixOffre offres={offres} courante={offreId} filtre={filtre} onChoisir={choisir} />
        )}
        {offrePresente && offre.statut === 'acceptee' && (
          <DemarchesPanel key={`demarches-${offre.id}`} offre={offre} candidature={candidature} onCandidature={setCandidature} />
        )}
        {offrePresente && lettre && entretiensEnHaut && panneauEntretiens}
        {offrePresente && (
          <div className="candidature-page__atelier">
            <div className="candidature-page__lettre">
              {erreurLettre ? (
                <Card className="candidature-page__erreur" role="alert">
                  <p>{erreurLettre}</p>
                  <Button variant="secondary" onClick={() => chargerLettre(offreId)}>
                    Réessayer
                  </Button>
                </Card>
              ) : lettre ? (
                <LettreLive offre={offre} lettre={lettre} profil={profil} onLettre={setLettre} />
              ) : (
                <p className="candidature-page__statut texte-secondaire">Chargement de la lettre…</p>
              )}
            </div>
            {lettre && (
              <aside className="candidature-page__envoi" aria-label="Envoi de la candidature">
                <EnvoiPanel offre={offre} lettre={lettre} profil={profil} contacts={contacts} onEnvoye={recharger} />
                {!offre.spontanee && <FormulairePanel key={offre.id} offre={offre} />}
              </aside>
            )}
          </div>
        )}
        {offrePresente && lettre && !entretiensEnHaut && panneauEntretiens}
      </>
    )
  }

  return (
    <div className="candidature-page">
      <h1 ref={titreRef} tabIndex={-1} className="visually-hidden">
        Candidature
      </h1>
      <p className="visually-hidden" role="status" aria-live="polite">
        {enCours ? 'Claude adapte la lettre et le CV…' : lettre?.statut === 'prete' ? 'La lettre et le CV sont prêts.' : ''}
      </p>
      <Etapes etapes={etapes} />
      <DocumentsPanel profil={profil} onProfil={setProfil} offre={offre} lettre={lettre} />
      {centre}
    </div>
  )
}
