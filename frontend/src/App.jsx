import { useEffect, useState } from 'react'
import TopNav from './components/TopNav'
import OffresPage from './pages/OffresPage'
import ContactsPage from './pages/ContactsPage'
import './styles/App.css'

const ENTREES = [
  { route: 'offres', libelle: 'Offres', icone: 'offres', Page: OffresPage },
  { route: 'contacts', libelle: 'Contacts', icone: 'contacts', Page: ContactsPage },
]

const lireRoute = () =>
  ENTREES.find((entree) => `#/${entree.route}` === window.location.hash) ?? ENTREES[0]

export default function App() {
  const [entree, setEntree] = useState(lireRoute)
  const [filtre, setFiltre] = useState('')

  useEffect(() => {
    const onHashChange = () => {
      setEntree(lireRoute())
      setFiltre('')
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    document.title = `${entree.libelle} – Work-Tracking`
  }, [entree])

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
        <Page filtre={filtre} />
      </main>
    </>
  )
}
