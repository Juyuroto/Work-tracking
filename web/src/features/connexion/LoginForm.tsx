'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Notice from '@/components/ui/Notice';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { unwrap } from '@/lib/api/request';
import { HOME_ROUTE } from '@/lib/session';
import { loginErrorMessage } from './login';
import '@/assets/css/LoginForm.css';

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/login', { body: { email: email.trim(), password } })),
    onSuccess: () => router.replace(HOME_ROUTE),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate();
  }

  const fields = login.error instanceof ApiError ? login.error.fields : {};
  const hasFieldErrors = Object.keys(fields).length > 0;

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      <h1>Connexion</h1>
      {login.isError && !hasFieldErrors && <Notice tone="danger">{loginErrorMessage(login.error)}</Notice>}
      <Field label="Adresse e-mail (obligatoire)" error={fields.email}>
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
      <Field label="Mot de passe (obligatoire)" error={fields.password}>
        {(props) => (
          <input
            {...props}
            className="control"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" pending={login.isPending || login.isSuccess} pendingLabel="Connexion…">
        Se connecter
      </Button>
    </form>
  );
}
