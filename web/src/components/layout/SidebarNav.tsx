import Link from 'next/link';
import Icon from '@/components/ui/Icon';
import { MAIN_LINKS, SECONDARY_LINKS, isActive } from '@/lib/navigation.ts';
import type { NavLink } from '@/lib/navigation.ts';
import '@/assets/css/SidebarNav.css';

interface SidebarNavProps {
  pathname: string;
  onLogout: () => void;
  isLoggingOut: boolean;
}

function LinkGroup({ links, pathname }: { links: NavLink[]; pathname: string }) {
  return (
    <ul className="sidebar-nav__list">
      {links.map(({ href, label, icon }) => (
        <li key={href}>
          <Link
            className="sidebar-nav__link"
            href={href}
            title={label}
            aria-current={isActive(pathname, href) ? 'page' : undefined}
          >
            <Icon name={icon} />
            <span className="sidebar-nav__label">{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function SidebarNav({ pathname, onLogout, isLoggingOut }: SidebarNavProps) {
  return (
    <nav className="sidebar-nav" aria-label="Navigation principale">
      <Link className="sidebar-nav__brand" href="/" title="Work-tracking">
        <span className="icon-pill">
          <Icon name="Target" size="lg" />
        </span>
        <span className="sidebar-nav__label sidebar-nav__brand-name">Work-tracking</span>
      </Link>
      <LinkGroup links={MAIN_LINKS} pathname={pathname} />
      <hr className="sidebar-nav__divider" />
      <LinkGroup links={SECONDARY_LINKS} pathname={pathname} />
      <button className="sidebar-nav__link sidebar-nav__logout" type="button" title="Se déconnecter" aria-busy={isLoggingOut || undefined} onClick={onLogout}>
        <Icon name="LogOut" />
        <span className="sidebar-nav__label">{isLoggingOut ? 'Déconnexion…' : 'Se déconnecter'}</span>
      </button>
    </nav>
  );
}
