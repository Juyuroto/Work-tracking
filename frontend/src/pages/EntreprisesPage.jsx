import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'
import useTache from '../utils/useTache'
import { MAX_ANALYSE, filtrerEntreprises, secteurProche } from '../utils/entreprises'
import Button from '../components/Button'
import Card from '../components/Card'
import EmptyState from '../components/EmptyState'
import EtatTache from '../components/EtatTache'
import EntrepriseRow from '../components/entreprises/EntrepriseRow'
import RechercheEntreprises from '../components/entreprises/RechercheEntreprises'
import '../styles/EntreprisesPage.css'

const ONGLETS = [
  { cle: 'proposee', libelle: 'À voir' },
  { cle: 'retenue', libelle: 'Retenues' },
  { cle: 'ecartee', libelle: 'Écartées' },
]

const VIDES = {
  proposee: 'Cherche des entreprises de ton secteur pour leur envoyer une candidature spontanée : choisis un secteur et un lieu, puis clique sur « Chercher ».',
  retenue: 'Aucune entreprise retenue. Retiens celles à qui tu veux écrire.',
  ecartee: 'Aucune entreprise écartée.',
}

export default function EntreprisesPage({ filtre = '' }) {
  const [entreprises, setEntreprises] = useState(null)
  const [options, setOptions] = useState(null)
  const [secteur, setSecteur] = useState('')
  const [erreur, setErreur] = useState('')
  const [alerte, setAlerte] = useState('')
  const [onglet, setOnglet] = useState('proposee')
  const [choisies, setChoisies] = useState([])
  const [occupe, setOccupe] = useState(false)
  const [retenue, setRetenue] = useState(null)

  const recharger = useCallback(async (signal) => {
    try {
      setEntreprises(await api.fetchEntreprises(signal))
      setErreur('')
    } catch (e) {
      if (e.name !== 'AbortError') setErreur(e.message)
    }
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    recharger(controle.signal)
    Promise.all([api.fetchOptionsEntreprises(controle.signal), api.fetchRecherche(controle.signal).catch(() => null)])
      .then(([opts, recherche]) => {
        setOptions(opts)
        setSecteur(secteurProche(recherche?.domaine, opts.secteurs.map((s) => s.nom)))
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setErreur(e.message)
      })
    return () => controle.abort()
  }, [recharger])

  const analyse = useTache('entreprises', '', () => recharger())

  const apresFiltre = useMemo(() => filtrerEntreprises(entreprises ?? [], filtre), [entreprises, filtre])
  const compteurs = useMemo(() => {
    const total = {}
    for (const e of apresFiltre) total[e.statut] = (total[e.statut] ?? 0) + 1
    return total
  }, [apresFiltre])
  const visibles = apresFiltre.filter((e) => e.statut === onglet)
  const suivantes = visibles.filter((e) => !e.analysee_le).slice(0, MAX_ANALYSE).map((e) => e.id)

  const basculer = (id) =>
    setChoisies((liste) => {
      if (liste.includes(id)) return liste.filter((i) => i !== id)
      return liste.length < MAX_ANALYSE ? [...liste, id] : liste
    })

  const etudier = async (ids) => {
    if (!ids.length) return
    setAlerte('')
    if (await analyse.lancer(() => api.analyserEntreprises(ids))) setChoisies([])
  }

  const modifier = async (id, action) => {
    setOccupe(true)
    setAlerte('')
    try {
      const maj = await action()
      setEntreprises((liste) => liste.map((e) => (e.id === id ? { ...e, ...maj } : e)))
      return true
    } catch (e) {
      setAlerte(e.message)
      return false
    } finally {
      setOccupe(false)
    }
  }

  const retenir = async (entreprise) => {
    let offreId = null
    const ok = await modifier(entreprise.id, async () => {
      offreId = (await api.retenirEntreprise(entreprise.id)).offre_id
      return { statut: 'retenue', offre_id: offreId }
    })
    if (ok) setRetenue({ nom: entreprise.nom, offreId })
  }

  let liste
  if (erreur && !entreprises) {
    liste = (
      <EmptyState title="Chargement impossible" action={<Button onClick={() => { setErreur(''); recharger() }}>Réessayer</Button>}>
        {erreur}
      </EmptyState>
    )
  } else if (!entreprises) {
    liste = <p className="entreprises-page__chargement texte-secondaire">Chargement des entreprises…</p>
  } else if (!visibles.length) {
    liste = (
      <EmptyState icon="entreprise" title={filtre.trim() ? 'Aucun résultat' : 'Rien ici'}>
        {filtre.trim() ? 'Aucune entreprise ne correspond à ta recherche.' : VIDES[onglet]}
      </EmptyState>
    )
  } else {
    liste = (
      <ul className="liste-reset">
        {visibles.map((e) => (
          <EntrepriseRow
            key={e.id}
            entreprise={e}
            coche={choisies.includes(e.id)}
            onCoche={onglet === 'proposee' ? () => basculer(e.id) : null}
            occupe={occupe}
            onStatut={(statut) => modifier(e.id, () => api.updateEntreprise(e.id, { statut }))}
            onRetenir={() => retenir(e)}
            onEmail={(email) => modifier(e.id, () => api.updateEntreprise(e.id, { email }))}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="entreprises-page">
      <h1 className="visually-hidden">Entreprises</h1>

      <aside className="entreprises-page__gauche">
        {options && secteur && (
          <RechercheEntreprises options={options} secteurInitial={secteur} onFini={() => recharger()} />
        )}
      </aside>

      <div className="entreprises-page__centre">
        <div role="status">
          {retenue && (
            <p className="entreprises-page__retenue">
              {retenue.nom} est retenue.{' '}
              <a href={`#/candidature/${retenue.offreId}`}>Préparer ma candidature</a>
            </p>
          )}
        </div>
        {alerte && (
          <p className="entreprises-page__erreur" role="alert">
            {alerte}
          </p>
        )}
        {erreur && entreprises && (
          <p className="entreprises-page__erreur" role="alert">
            {erreur}
          </p>
        )}
        <ul className="entreprises-page__onglets liste-reset">
          {ONGLETS.map(({ cle, libelle }) => (
            <li key={cle}>
              <button
                type="button"
                className="entreprises-page__onglet"
                aria-pressed={onglet === cle}
                onClick={() => setOnglet(cle)}
              >
                {libelle} <span className="entreprises-page__nombre">{compteurs[cle] ?? 0}</span>
              </button>
            </li>
          ))}
        </ul>

        {onglet === 'proposee' && visibles.length > 0 && (
          <Card as="div" className="entreprises-page__etude">
            <p className="texte-secondaire">Claude cherche leur site et une adresse de contact (5 au plus à la fois).</p>
            {choisies.length > 0 ? (
              <Button icon="etincelle" disabled={analyse.active} onClick={() => etudier(choisies)}>
                Étudier avec Claude ({choisies.length})
              </Button>
            ) : (
              <Button icon="etincelle" disabled={analyse.active || !suivantes.length} onClick={() => etudier(suivantes)}>
                {suivantes.length ? `Étudier les ${suivantes.length} suivantes` : 'Tout est étudié'}
              </Button>
            )}
            <EtatTache
              tache={analyse.tache}
              erreur={analyse.erreur}
              onAnnuler={analyse.annuler}
              onReessayer={() => etudier(choisies.length ? choisies : suivantes)}
              libelle="Claude étudie les entreprises…"
            />
          </Card>
        )}

        <Card as="div" sansMarge>
          {liste}
        </Card>
      </div>
    </div>
  )
}
