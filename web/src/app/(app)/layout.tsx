import type { ReactNode } from 'react';
import AppNav from '@/components/layout/AppNav';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppNav />
      <main id="contenu" className="page" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
