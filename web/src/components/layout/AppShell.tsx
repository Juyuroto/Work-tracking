import type { ReactNode } from 'react';
import AppNav from './AppNav';
import '@/assets/css/AppShell.css';

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <AppNav />
      <main id="contenu" className="page app-shell__main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
