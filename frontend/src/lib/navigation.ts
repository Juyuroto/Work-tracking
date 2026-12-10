import type { IconName } from './icons.ts';

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
}

export const MAIN_LINKS: NavLink[] = [
  { href: '/', label: 'Aujourd’hui', icon: 'LayoutDashboard' },
  { href: '/offres', label: 'Offres', icon: 'Search' },
  { href: '/candidatures', label: 'Candidatures', icon: 'Kanban' },
  { href: '/entreprises', label: 'Entreprises', icon: 'Building2' },
  { href: '/contacts', label: 'Contacts', icon: 'Users' },
];

export const SECONDARY_LINKS: NavLink[] = [
  { href: '/activite', label: 'Activité', icon: 'Activity' },
  { href: '/plateformes', label: 'Plateformes', icon: 'Globe' },
  { href: '/profil', label: 'Profil', icon: 'UserRound' },
  { href: '/reglages', label: 'Réglages', icon: 'Settings' },
];

export const TAB_LINKS: NavLink[] = MAIN_LINKS.slice(0, 4);

export const SHEET_LINKS: NavLink[] = [...MAIN_LINKS.slice(4), ...SECONDARY_LINKS];

export function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export function isAnyActive(pathname: string, links: NavLink[]): boolean {
  return links.some(({ href }) => isActive(pathname, href));
}
