import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../services/api'
import { LIBELLES_STATUT, passeEnCours } from '../utils/format'
import { ecrireTri, lireTri, trierOffres } from '../utils/offres'
import useTache from '../utils/useTache'
import Button from '../components/Button'
import Card from '../components/Card'
import Dialog from '../components/Dialog'
import EmptyState from '../components/EmptyState'
import OffreDetail from '../components/offres/OffreDetail'
import OffreFormDialog from '../components/offres/OffreFormDialog'
import OffreRow from '../components/offres/OffreRow'
import RecherchePanel from '../components/offres/RecherchePanel'
import MesOffres from '../components/offres/MesOffres'
import '../styles/OffresPage.css'

const ONGLETS = [
  { cle: 'nouvelle', libelle: 'Nouvelles' },
  { cle: 'enregistree', libelle: 'Enregistrées' },
  { cle: 'postulee', libelle: 'Postulées' },
  { cle: 'reponse', libelle: 'Réponses' },
  { cle: 'entretien', libelle: 'Entretiens' },
  { cle: 'refusee', libelle: 'Refusées' },
  { cle: 'acceptee', libelle: 'Acceptées' },
  { cle: 'ecartee', libelle: 'Écartées' },
  { cle: 'toutes', libelle: 'Toutes' },
]

const VIDES = {
  nouvelle: 'Aucune nouvelle offre. Lance une recherche ou attends la prochaine passe.',
  enregistree: 'Aucune offre enregistrée. Utilise le signet pour garder une offre de côté.',
  postulee: 'Aucune candidature envoyée pour le moment.',
  reponse: 'Aucune réponse reçue pour le moment.',
  entretien: "Aucun entretien en cours.",
  refusee: 'Aucune offre refusée.',
  acceptee: 'Aucune offre acceptée pour le moment.',
  ecartee: 'Aucune offre écartée.',
  toutes: 'Aucune offre. Lance une recherche ou ajoute une offre à la main.',
}

const normaliser = (texte) =>
  (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const TYPES_NOTATION = ['note', 'verification']

const PANNEAU = '(min-width: 1280px)'

function usePanneau() {
  const [actif, setActif] = useState(() => window.matchMedia(PANNEAU).matches)
  useEffect(() => {
    const mql = window.matchMedia(PANNEAU)
    const onChange = (e) => setActif(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])
  return actif
}

export default function OffresPage({ filtre = '' }) {
  const [offres, setOffres] = useState(null)
  const [recherche, setRecherche] = useState(null)
  const [erreur, setErreur] = useState('')
  const [onglet, setOnglet] = useState('nouvelle')
  const [selectionId, setSelectionId] = useState(null)
  const [message, setMessage] = useState('')
  const [ajout, setAjout] = useState(false)
  const [lancement, setLancement] = useState(false)
  const [alerte, setAlerte] = useState('')
  const [tri, setTri] = useState(lireTri)
  const [masquerExpirees, setMasquerExpirees] = useState(false)
  const [notation, setNotation] = useState(false)
  const [renotation, setRenotation] = useState(false)
  const [lectureLancee, setLectureLancee] = useState(false)
  const panneau = usePanneau()
  const enVol = useRef(0)
  const notationVue = useRef(false)
  const version = useRef(0)

  const charger = useCallback(async (signal, sansEcraser = false) => {
    const depart = version.current
    try {
      const [listeOffres, laRecherche, activite] = await Promise.all([
        api.fetchOffres(signal),
        api.fetchRecherche(signal),
        api.fetchActivite(signal).catch(() => null),
      ])
      const enNotation = Boolean(activite?.taches?.some((t) => TYPES_NOTATION.includes(t.type)))
      setNotation(enNotation)
      if (enNotation) notationVue.current = true
      else if (notationVue.current) {
        notationVue.current = false
        setRenotation(false)
      }
      if (sansEcraser && (enVol.current || version.current !== depart)) return
      setOffres(listeOffres)
      setRecherche(laRecherche)
      setErreur('')
    } catch (e) {
      if (e.name !== 'AbortError') setErreur(e.message)
    }
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    charger(controle.signal)
    return () => controle.abort()
  }, [charger])

  useEffect(() => {
    if (!renotation) return undefined
    const minuteur = setTimeout(() => setRenotation(false), 10 * 60_000)
    return () => clearTimeout(minuteur)
  }, [renotation])

  const actif = Boolean(recherche?.demande_en_attente || passeEnCours(recherche) || notation || renotation)
  useEffect(() => {
    if (!actif) return undefined
    const controle = new AbortController()
    const minuteur = setInterval(() => charger(controle.signal, true), 20_000)
    return () => {
      clearInterval(minuteur)
      controle.abort()
    }
  }, [actif, charger])

  const reessayer = () => {
    setErreur('')
    charger()
  }

  const lancer = async () => {
    setLancement(true)
    try {
      setRecherche(await api.lancerRecherche())
      setMessage('Recherche demandée.')
    } catch (e) {
      setMessage(e.message)
    } finally {
      setLancement(false)
    }
  }

  const annuler = async () => {
    const enCours = passeEnCours(recherche)
    try {
      setRecherche(await api.annulerRecherche())
      setMessage(enCours ? "Annulation demandée, l'agent s'arrête sous quelques secondes." : 'Recherche annulée.')
    } catch (e) {
      setMessage(e.message)
    }
  }

  const modifier = async (id, patch) => {
    const avant = offres.find((o) => o.id === id)
    if (!avant) return false
    enVol.current += 1
    version.current += 1
    setAlerte('')
    setOffres((liste) => liste.map((o) => (o.id === id ? { ...o, ...patch } : o)))
    try {
      const maj = await api.updateOffre(id, patch)
      setOffres((liste) => liste.map((o) => (o.id === id ? { ...o, ...maj } : o)))
      setMessage(patch.statut ? `Offre passée en « ${LIBELLES_STATUT[patch.statut]} ».` : 'Notes enregistrées.')
      return true
    } catch (e) {
      const retour = Object.fromEntries(Object.keys(patch).map((k) => [k, avant[k]]))
      setOffres((liste) => liste.map((o) => (o.id === id ? { ...o, ...retour } : o)))
      setAlerte(`${e.message} La modification a été annulée.`)
      setMessage(`${e.message} La modification a été annulée.`)
      return false
    } finally {
      enVol.current -= 1
    }
  }

  const supprimer = async (id) => {
    enVol.current += 1
    version.current += 1
    setAlerte('')
    try {
      await api.deleteOffre(id)
      setOffres((liste) => liste.filter((o) => o.id !== id))
      setSelectionId(null)
      setMessage('Offre supprimée.')
    } catch (e) {
      setAlerte(e.message)
      setMessage(e.message)
    } finally {
      enVol.current -= 1
    }
  }

  const apresLecture = async (tache) => {
    if (tache.statut !== 'ok' || !tache.resultat?.offre_id) return
    await charger()
    setOnglet('enregistree')
    setSelectionId(tache.resultat.offre_id)
    setAjout(false)
    setLectureLancee(false)
    setMessage('Offre ajoutée.')
  }

  const fermerAjout = () => {
    setAjout(false)
    if (!lien.active) setLectureLancee(false)
  }

  const lien = useTache('annonce', '', apresLecture)

  const choisirTri = (valeur) => {
    setTri(valeur)
    ecrireTri(valeur)
  }

  const renoter = async () => {
    try {
      const { a_noter: nombre } = await api.noterOffres()
      notationVue.current = false
      setRenotation(nombre > 0)
      setMessage(nombre === 0 ? 'Rien à noter.' : nombre > 1 ? `${nombre} offres à noter.` : `${nombre} offre à noter.`)
    } catch (e) {
      setMessage(e.message)
    }
  }

  const ajouter = async (data) => {
    const creee = await api.createOffre(data)
    setOffres((liste) => [creee, ...liste])
    setOnglet(creee.statut)
    setSelectionId(creee.id)
    setAjout(false)
    setMessage('Offre ajoutée.')
  }

  const apresFiltre = useMemo(() => {
    if (!offres) return []
    const terme = normaliser(filtre.trim())
    if (!terme) return offres
    return offres.filter((o) =>
      [o.titre, o.entreprise, o.lieu].some((champ) => normaliser(champ).includes(terme)),
    )
  }, [offres, filtre])

  const compteurs = useMemo(() => {
    const total = { toutes: apresFiltre.length }
    for (const o of apresFiltre) total[o.statut] = (total[o.statut] ?? 0) + 1
    return total
  }, [apresFiltre])

  const dansOnglet = useMemo(
    () => apresFiltre.filter((o) => onglet === 'toutes' || o.statut === onglet),
    [apresFiltre, onglet],
  )
  const aDesExpirees = dansOnglet.some((o) => o.expiree)
  const visibles = useMemo(
    () => trierOffres(dansOnglet, tri, masquerExpirees),
    [dansOnglet, tri, masquerExpirees],
  )

  const selection = offres?.find((o) => o.id === selectionId) ?? null

  const detail = (enDialog) =>
    selection && (
      <OffreDetail
        key={selection.id}
        offre={selection}
        enDialog={enDialog}
        onStatut={(statut) => modifier(selection.id, { statut })}
        onNotes={(notes) => modifier(selection.id, { notes })}
        onSupprimer={() => supprimer(selection.id)}
      />
    )

  let liste
  if (erreur && !offres) {
    liste = (
      <EmptyState title="Chargement impossible" action={<Button onClick={reessayer}>Réessayer</Button>}>
        {erreur}
      </EmptyState>
    )
  } else if (!offres) {
    liste = <p className="offres-page__chargement texte-secondaire">Chargement des offres…</p>
  } else if (!visibles.length) {
    liste = (
      <EmptyState icon="offres" title={filtre.trim() ? 'Aucun résultat' : 'Rien ici'}>
        {filtre.trim() ? 'Aucune offre ne correspond à ta recherche.' : VIDES[onglet]}
      </EmptyState>
    )
  } else {
    liste = (
      <ul className="offres-page__liste liste-reset">
        {visibles.map((offre) => (
          <OffreRow
            key={offre.id}
            offre={offre}
            selectionnee={offre.id === selectionId}
            onSelect={() => setSelectionId(offre.id)}
            onStatut={(statut) => modifier(offre.id, { statut })}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="offres-page">
      <h1 className="visually-hidden">Offres</h1>
      <p className="visually-hidden" role="status" aria-live="polite">
        {message}
      </p>

      <aside className="offres-page__gauche">
        <RecherchePanel
          recherche={recherche}
          lancement={lancement}
          onLancer={lancer}
          onAnnuler={annuler}
          onSaved={setRecherche}
          onMessage={setMessage}
        />
        <MesOffres offres={offres} onChoisir={setOnglet} />
      </aside>

      <div className="offres-page__centre">
        {alerte && (
          <p className="offres-page__erreur" role="alert">
            {alerte}
          </p>
        )}
        {erreur && offres && (
          <p className="offres-page__erreur" role="alert">
            {erreur} <Button variant="tertiary" small onClick={reessayer}>Réessayer</Button>
          </p>
        )}
        <div className="offres-page__barre">
          <ul className="offres-page__onglets liste-reset">
            {ONGLETS.map(({ cle, libelle }) => (
              <li key={cle}>
                <button
                  type="button"
                  className="offres-page__onglet"
                  aria-pressed={onglet === cle}
                  onClick={() => setOnglet(cle)}
                >
                  {libelle} <span className="offres-page__nombre">{compteurs[cle] ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" icon="plus" className="offres-page__ajout" onClick={() => setAjout(true)}>
            Ajouter une offre
          </Button>
        </div>

        <div className="offres-page__outils">
          <label className="offres-page__tri">
            Trier par
            <select
              className="field__control field__control--select"
              value={tri}
              onChange={(e) => choisirTri(e.target.value)}
            >
              <option value="date">Date</option>
              <option value="correspondance">Correspondance</option>
            </select>
          </label>
          {aDesExpirees && (
            <label className="offres-page__masquer">
              <input type="checkbox" checked={masquerExpirees} onChange={(e) => setMasquerExpirees(e.target.checked)} />
              Masquer les expirées
            </label>
          )}
          <Button variant="tertiary" small icon="etincelle" className="offres-page__renoter" onClick={renoter}>
            Renoter
          </Button>
        </div>

        <div className="offres-page__corps">
          <Card as="div" sansMarge className="offres-page__carte-liste">
            {liste}
          </Card>
          {panneau && (
            <Card as="div" className="offres-page__panneau">
              {selection ? (
                detail(false)
              ) : (
                <p className="texte-secondaire">Sélectionne une offre pour voir son détail.</p>
              )}
            </Card>
          )}
        </div>
      </div>

      {!panneau && selection && (
        <Dialog title={selection.titre} onClose={() => setSelectionId(null)}>
          {detail(true)}
        </Dialog>
      )}
      {ajout && (
        <OffreFormDialog
          onClose={fermerAjout}
          onSubmit={ajouter}
          lien={{ ...lien, lancee: lectureLancee, onLancer: () => setLectureLancee(true) }}
        />
      )}
    </div>
  )
}
