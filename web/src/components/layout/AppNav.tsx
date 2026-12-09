'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import { LOGIN_ROUTE } from '@/lib/session';
import Button from '@/components/ui/Button';
import '@/assets/css/AppNav.css';

const LINKS = [
  { href: '/', label: 'Aujourd’hui' },
  { href: '/offres', label: 'Offres' },
  { href: '/candidatures', label: 'Candidatures' },
  { href: '/entreprises', label: 'Entreprises' },
  { href: '/contacts', label: 'Contacts' },
  { href: '/activite', label: 'Activité' },
  { href: '/profil', label: 'Profil' },
  { href: '/reglages', label: 'Réglages' },
];

function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/logout')),
    onSettled: () => {
      queryClient.clear();
      router.replace(LOGIN_ROUTE);
    },
  });

  return (
    <header className="app-nav">
      <div className="app-nav__inner">
        <span className="app-nav__brand">Work-tracking</span>
        <Button onClick={() => logout.mutate()} pending={logout.isPending} pendingLabel="Déconnexion…">
          Se déconnecter
        </Button>
        <nav className="app-nav__menu" aria-label="Navigation principale">
          <ul className="app-nav__list">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link className="app-nav__link" href={href} aria-current={isActive(pathname, href) ? 'page' : undefined}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
