import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../services/api'
import Button from '../components/Button'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import CarteSuivi from '../components/suivi/CarteSuivi'
import ProchainsEntretiens from '../components/suivi/ProchainsEntretiens'
import TableauDeBord from '../components/suivi/TableauDeBord'
import SuiviDialog from '../components/suivi/SuiviDialog'
import { COLONNES, colonneDe } from '../components/suivi/colonnes'
import { texteSuppression } from '../utils/format'
import '../styles/SuiviPage.css'

const RAFRAICHISSEMENT_MS = 30_000

const normaliser = (texte) => (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export default function SuiviPage({ filtre = '' }) {
  const [candidatures, setCandidatures] = useState(null)
  const [erreur, setErreur] = useState('')
  const [colonne, setColonne] = useState('')
  const [selectionId, setSelectionId] = useState(null)
  const [aSupprimer, setASupprimer] = useState(null)
  const [erreurSuppression, setErreurSuppression] = useState('')
  const titreRef = useRef(null)
  const [maintenant, setMaintenant] = useState(() => Date.now())

  const charger = useCallback(async (signal) => {
    try {
      setCandidatures(await api.fetchCandidatures(signal))
      setMaintenant(Date.now())
      setErreur('')
    } catch (e) {
      if (e.name !== 'AbortError') setErreur(e.message)
    }
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    charger(controle.signal)
    const minuteur = setInterval(() => {
      if (!document.hidden) charger(controle.signal)
    }, RAFRAICHISSEMENT_MS)
    return () => {
      clearInterval(minuteur)
      controle.abort()
    }
  }, [charger])

  const apresRecherche = useMemo(() => {
    const terme = normaliser(filtre.trim())
    if (!candidatures || !terme) return candidatures ?? []
    return candidatures.filter(({ offre }) =>
      [offre.titre, offre.entreprise, offre.lieu].some((champ) => normaliser(champ).includes(terme)),
    )
  }, [candidatures, filtre])

  const groupes = useMemo(() => {
    const parCle = Object.fromEntries(COLONNES.map((c) => [c.cle, []]))
    for (const c of apresRecherche) parCle[colonneDe(c.etape).cle].push(c)
    return parCle
  }, [apresRecherche])

  const nonLues = apresRecherche.reduce((total, c) => total + c.reponses_non_lues, 0)
  const colonnesVisibles = COLONNES.filter((c) => !colonne || c.cle === colonne)
  const selection = candidatures?.find((c) => c.offre.id === selectionId) ?? null

  const apresVues = useCallback(() => {
    charger()
    window.dispatchEvent(new Event('suivi-maj'))
  }, [charger])

  const supprimer = async () => {
    const { offre } = aSupprimer
    setASupprimer(null)
    try {
      await api.deleteOffre(offre.id)
    } catch (e) {
      setErreurSuppression(e.message)
      return
    }
    setErreurSuppression('')
    setCandidatures((liste) => liste.filter((c) => c.offre.id !== offre.id))
    setSelectionId(null)
    window.dispatchEvent(new Event('suivi-maj'))
    requestAnimationFrame(() => titreRef.current?.focus())
  }

  let corps
  if (erreur && !candidatures) {
    corps = (
      <EmptyState title="Chargement impossible" action={<Button onClick={() => charger()}>Réessayer</Button>}>
        {erreur}
      </EmptyState>
    )
  } else if (!candidatures) {
    corps = <p className="suivi-page__chargement texte-secondaire">Chargement des candidatures…</p>
  } else if (!candidatures.length) {
    corps = (
      <EmptyState icon="lettre" title="Rien à suivre">
        Aucune candidature : prépare-en une depuis une offre.
      </EmptyState>
    )
  } else if (!apresRecherche.length) {
    corps = (
      <EmptyState icon="recherche" title="Aucun résultat">
        Aucune candidature ne correspond à ta recherche.
      </EmptyState>
    )
  } else {
    corps = (
      <div className="suivi-page__tableau">
        {colonnesVisibles.map(({ cle, libelle, icone }) => (
          <section key={cle} className={`suivi-page__colonne suivi-page__colonne--${cle}`} aria-labelledby={`suivi-${cle}`}>
            <h2 id={`suivi-${cle}`} className="suivi-page__colonne-titre">
              <Icon name={icone} size="sm" />
              {libelle}
              <span className="suivi-page__nombre">{groupes[cle].length}</span>
            </h2>
            {groupes[cle].length ? (
              <ul className="suivi-page__cartes liste-reset">
                {groupes[cle].map((c) => (
                  <CarteSuivi
                    key={c.offre.id}
                    candidature={c}
                    maintenant={maintenant}
                    onOuvrir={() => setSelectionId(c.offre.id)}
                    onSupprimer={() => setASupprimer(c)}
                  />
                ))}
              </ul>
            ) : (
              <p className="suivi-page__vide texte-secondaire">Aucune candidature</p>
            )}
          </section>
        ))}
      </div>
    )
  }

  return (
    <div className="suivi-page">
      <h1 className="visually-hidden" ref={titreRef} tabIndex={-1}>Suivi des candidatures</h1>
      {erreur && candidatures && (
        <p className="suivi-page__erreur" role="alert">
          {erreur} <Button variant="tertiary" small onClick={() => charger()}>Réessayer</Button>
        </p>
      )}
      {erreurSuppression && (
        <p className="suivi-page__erreur" role="alert">
          {erreurSuppression}
        </p>
      )}
      <TableauDeBord maj={maintenant} />
      <ProchainsEntretiens maj={maintenant} />
      <ul className="suivi-page__compteurs liste-reset" aria-live="polite" aria-label="Filtrer par étape">
        {COLONNES.map(({ cle, libelle, icone }) => (
          <li key={cle}>
            <button
              type="button"
              className={`suivi-page__compteur suivi-page__compteur--${cle}`}
              aria-pressed={colonne === cle}
              onClick={() => setColonne(colonne === cle ? '' : cle)}
            >
              <Icon name={icone} className="suivi-page__compteur-icone" />
              <span className="suivi-page__compteur-nombre">{groupes[cle].length}</span>
              <span className="suivi-page__compteur-libelle">{libelle}</span>
              {cle === 'reponses' && nonLues > 0 && (
                <span className="badge badge--alerte">
                  {nonLues} non lue{nonLues > 1 ? 's' : ''}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {corps}
      {selection && (
        <SuiviDialog
          key={selection.offre.id}
          candidature={selection}
          onClose={() => setSelectionId(null)}
          onVues={apresVues}
          onSupprimer={() => setASupprimer(selection)}
        />
      )}
      {aSupprimer && (
        <ConfirmDialog
          title="Supprimer définitivement ?"
          text={texteSuppression(aSupprimer.offre)}
          onConfirm={supprimer}
          onCancel={() => setASupprimer(null)}
        />
      )}
    </div>
  )
}
