import { useEffect, useRef, useState } from 'react'
import TopNav from './components/TopNav'
import OffresPage from './pages/OffresPage'
import ContactsPage from './pages/ContactsPage'
import EntreprisesPage from './pages/EntreprisesPage'
import SuiviPage from './pages/SuiviPage'
import CandidaturePage from './pages/CandidaturePage'
import ParametresPage from './pages/ParametresPage'
import './styles/App.css'

const ENTREES = [
  { route: 'offres', libelle: 'Offres', icone: 'offres', Page: OffresPage },
  { route: 'entreprises', libelle: 'Entreprises', court: 'Sociétés', icone: 'entreprise', Page: EntreprisesPage },
  { route: 'suivi', libelle: 'Suivi', icone: 'envoyer', Page: SuiviPage },
  { route: 'contacts', libelle: 'Contacts', icone: 'contacts', Page: ContactsPage },
  { route: 'candidature', libelle: 'Candidature', court: 'Postuler', icone: 'lettre', Page: CandidaturePage },
  { route: 'parametres', libelle: 'Paramètres', court: 'Réglages', icone: 'reglages', Page: ParametresPage },
]

const lireRoute = () => {
  const [route, param = ''] = window.location.hash.replace(/^#\//, '').split('/')
  const entree = ENTREES.find((e) => e.route === route)
  return { ...(entree ?? ENTREES[0]), param: entree ? param : '' }
}

export default function App() {
  const [entree, setEntree] = useState(lireRoute)
  const [filtre, setFiltre] = useState('')

  const routeCourante = useRef(entree.route)

  useEffect(() => {
    const onHashChange = () => {
      const suivante = lireRoute()
      setEntree(suivante)
      if (suivante.route !== routeCourante.current) setFiltre('')
      routeCourante.current = suivante.route
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    document.title = `${entree.libelle} – Work-tracking`
  }, [entree.libelle])

  const { Page } = entree

  return (
    <>
      <a className="app__skip" href="#contenu" onClick={(e) => {
        e.preventDefault()
        document.getElementById('contenu').focus()
      }}>
        Aller au contenu
      </a>
      <TopNav entrees={ENTREES} active={entree.route} filtre={filtre} onFiltre={setFiltre} />
      <main id="contenu" className="app__main" tabIndex={-1}>
        <Page filtre={filtre} param={entree.param} />
      </main>
    </>
  )
}
