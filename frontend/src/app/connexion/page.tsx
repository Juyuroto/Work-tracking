import type { Metadata } from 'next';
import LoginForm from '@/features/connexion/LoginForm';

export const metadata: Metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ suite?: string | string[] }> }) {
  const { suite } = await searchParams;
  return (
    <main id="contenu" className="auth-page" tabIndex={-1}>
      <LoginForm next={typeof suite === 'string' ? suite : undefined} />
    </main>
  );
}
