import Icon from './Icon'
import Logo from './Logo'
import ActiviteClaude from './ActiviteClaude'
import '../styles/TopNav.css'

export default function TopNav({ entrees, active, filtre, onFiltre }) {
  return (
    <header className="topnav">
      <div className="topnav__inner">
        <a className="topnav__logo" href={`#/${entrees[0].route}`} aria-label="Work-Tracking, accueil">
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
          {entrees.map(({ route, libelle, icone }) => (
            <a
              key={route}
              className="topnav__link"
              href={`#/${route}`}
              aria-current={route === active ? 'page' : undefined}
            >
              <Icon name={icone} />
              <span>{libelle}</span>
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
