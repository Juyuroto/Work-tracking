import { useEffect, useState } from 'react'
import Button from '../components/Button'
import EmptyState from '../components/EmptyState'
import BoiteSection from '../components/parametres/BoiteSection'
import CandidatureSection from '../components/parametres/CandidatureSection'
import ClaudeSection from '../components/parametres/ClaudeSection'
import InfosCandidatSection from '../components/parametres/InfosCandidatSection'
import ProjetsCompetencesSection from '../components/parametres/ProjetsCompetencesSection'
import RemiseAZeroSection from '../components/parametres/RemiseAZeroSection'
import SourcesSection from '../components/parametres/SourcesSection'
import SitesCarrieresSection from '../components/parametres/SitesCarrieresSection'
import useParametres from '../components/parametres/useParametres'
import '../styles/ParametresPage.css'

const SECTIONS = [
  { id: 'sources', libelle: 'Sources', Composant: SourcesSection },
  { id: 'sites', libelle: 'Sites carrières', Composant: SitesCarrieresSection },
  { id: 'infos', libelle: 'Mes infos', Composant: InfosCandidatSection },
  { id: 'projets', libelle: 'Projets', Composant: ProjetsCompetencesSection },
  { id: 'candidature', libelle: 'Candidature', Composant: CandidatureSection },
  { id: 'claude', libelle: 'Claude', Composant: ClaudeSection },
  { id: 'boite', libelle: 'Boîte mail', Composant: BoiteSection },
  { id: 'remise', libelle: 'Remise à zéro', Composant: RemiseAZeroSection },
]

const reduireMouvement = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function ParametresPage() {
  const { parametres, erreur, etats, charger, sauver } = useParametres()
  const [courante, setCourante] = useState(SECTIONS[0].id)

  useEffect(() => {
    if (!parametres) return undefined
    const observateur = new IntersectionObserver(
      (entrees) => {
        const visible = entrees.find((e) => e.isIntersecting)
        if (visible) setCourante(visible.target.id)
      },
      { rootMargin: '-30% 0px -60% 0px' },
    )
    SECTIONS.forEach(({ id }) => observateur.observe(document.getElementById(id)))
    return () => observateur.disconnect()
  }, [parametres])

  const aller = (id) => {
    const section = document.getElementById(id)
    section.scrollIntoView({ behavior: reduireMouvement() ? 'auto' : 'smooth' })
    section.focus({ preventScroll: true })
    setCourante(id)
  }

  let corps
  if (erreur && !parametres) {
    corps = (
      <EmptyState icon="reglages" title="Chargement impossible" action={<Button onClick={() => charger()}>Réessayer</Button>}>
        {erreur}
      </EmptyState>
    )
  } else if (!parametres) {
    corps = (
      <div className="parametres__chargement" role="status">
        <span className="parametres__message">Chargement des paramètres…</span>
        {SECTIONS.map(({ id }) => (
          <div key={id} className="parametres__squelette" aria-hidden="true" />
        ))}
      </div>
    )
  } else {
    corps = (
      <div className="parametres__sections">
        {SECTIONS.map(({ id, Composant }) => (
          <Composant key={id} parametres={parametres} etat={etats[id]} sauver={sauver} />
        ))}
      </div>
    )
  }

  return (
    <div className="parametres">
      <div className="parametres__entete">
        <h1>Paramètres</h1>
        <p className="texte-secondaire">Règle la veille, tes candidatures et tes relances.</p>
      </div>
      {parametres && (
        <nav className="parametres__nav" aria-label="Sections des paramètres">
          <ul className="parametres__onglets">
            {SECTIONS.map(({ id, libelle }) => (
              <li key={id}>
                <button
                  type="button"
                  className="parametres__lien"
                  aria-current={courante === id ? 'true' : undefined}
                  onClick={() => aller(id)}
                >
                  {libelle}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {corps}
    </div>
  )
}
