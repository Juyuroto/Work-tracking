import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@/assets/css/variables.css';
import '@/assets/css/global.css';

export const metadata: Metadata = {
  title: 'Work-tracking',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
