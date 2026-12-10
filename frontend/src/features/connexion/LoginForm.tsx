'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import Notice from '@/components/ui/Notice';
import { api } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { unwrap } from '@/lib/api/request';
import { safeNextPath } from '@/lib/next-path';
import { loginErrorMessage } from './login';
import '@/assets/css/LoginForm.css';

export default function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const login = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/login', { body: { email: email.trim(), password } })),
    onSuccess: () => router.replace(safeNextPath(next)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate();
  }

  const fields = isApiError(login.error) ? login.error.fields : {};
  const hasFieldErrors = Object.keys(fields).length > 0;

  return (
    <form className="login-form" onSubmit={handleSubmit} aria-label="Connexion" noValidate>
      <header className="login-form__brand">
        <span className="icon-pill login-form__logo">
          <Icon name="Target" size="lg" />
        </span>
        <h1>Work-tracking</h1>
        <p className="login-form__tagline">Suivi de recherche</p>
      </header>
      {login.isError && !hasFieldErrors && <Notice tone="danger">{loginErrorMessage(login.error)}</Notice>}
      <Field label="Adresse e-mail (obligatoire)" error={fields.email} icon="Mail">
        {(props) => (
          <input
            {...props}
            className="control"
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <Field
        label="Mot de passe (obligatoire)"
        error={fields.password}
        icon="Lock"
        trailing={
          <Button
            variant="ghost"
            iconOnly
            icon={isPasswordShown ? 'EyeOff' : 'Eye'}
            aria-label="Afficher le mot de passe"
            aria-pressed={isPasswordShown}
            onClick={() => setIsPasswordShown((shown) => !shown)}
          />
        }
      >
        {(props) => (
          <input
            {...props}
            className="control"
            type={isPasswordShown ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" large block icon="ArrowRight" pending={login.isPending || login.isSuccess} pendingLabel="Connexion…">
        Se connecter
      </Button>
    </form>
  );
}
