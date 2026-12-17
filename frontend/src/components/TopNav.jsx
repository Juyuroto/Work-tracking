import { useEffect, useState } from 'react'
import { api } from '../services/api'
import Icon from './Icon'
import Logo from './Logo'
import ActiviteClaude from './ActiviteClaude'
import '../styles/TopNav.css'

const INTERVALLE_MS = 60_000

function useNonLues() {
  const [nombre, setNombre] = useState(0)
  useEffect(() => {
    let controle = new AbortController()
    const charger = async () => {
      controle.abort()
      controle = new AbortController()
      try {
        const liste = await api.fetchCandidatures(controle.signal)
        setNombre(liste.reduce((total, c) => total + c.reponses_non_lues, 0))
      } catch {
        return
      }
    }
    charger()
    const minuteur = setInterval(() => {
      if (!document.hidden) charger()
    }, INTERVALLE_MS)
    window.addEventListener('suivi-maj', charger)
    return () => {
      clearInterval(minuteur)
      window.removeEventListener('suivi-maj', charger)
      controle.abort()
    }
  }, [])
  return nombre
}

export default function TopNav({ entrees, active, filtre, onFiltre }) {
  const nonLues = useNonLues()
  return (
    <header className="topnav">
      <div className="topnav__inner">
        <a className="topnav__logo" href={`#/${entrees[0].route}`} aria-label="Work-tracking, accueil">
          <Logo />
        </a>
        <form className="topnav__search" role="search" onSubmit={(e) => e.preventDefault()}>
          <Icon name="recherche" className="topnav__search-icon" />
          <input
            className="topnav__input"
            type="search"
            aria-label="Rechercher"
            placeholder="Rechercher"
            value={filtre}
            onChange={(e) => onFiltre(e.target.value)}
          />
        </form>
        <ActiviteClaude />
        <nav className="topnav__nav" aria-label="Navigation principale">
          {entrees.map(({ route, libelle, court, icone }) => (
            <a
              key={route}
              className="topnav__link"
              href={`#/${route}`}
              aria-current={route === active ? 'page' : undefined}
              aria-label={route === 'suivi' && nonLues > 0 ? `${libelle}, ${nonLues} réponse${nonLues > 1 ? 's' : ''} non lue${nonLues > 1 ? 's' : ''}` : undefined}
            >
              <span className="topnav__icone">
                <Icon name={icone} />
                {route === 'suivi' && nonLues > 0 && (
                  <span className="topnav__pastille" aria-hidden="true">
                    {nonLues > 99 ? '99+' : nonLues}
                  </span>
                )}
              </span>
              {court ? (
                <>
                  <span className="topnav__long">{libelle}</span>
                  <span className="topnav__court">{court}</span>
                </>
              ) : (
                <span>{libelle}</span>
              )}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
