import type { Metadata } from 'next';
import LoginForm from '@/features/connexion/LoginForm';

export const metadata: Metadata = { title: 'Connexion' };

export default function LoginPage() {
  return (
    <main id="contenu" className="page" tabIndex={-1}>
      <LoginForm />
    </main>
  );
}
