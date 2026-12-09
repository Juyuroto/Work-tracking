import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import Providers from '@/components/layout/Providers';
import '@/assets/css/variables.css';
import '@/assets/css/global.css';

export const metadata: Metadata = {
  title: { default: 'Work-tracking', template: '%s · Work-tracking' },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="fr">
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
