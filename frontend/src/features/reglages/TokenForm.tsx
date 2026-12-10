'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import Icon from '@/components/ui/Icon';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Scope, TokenCreated } from '@/lib/api/types';
import { useCreateToken } from './hooks';
import { ALL_SCOPES, READ_SCOPES, SCOPE_ICONS, SCOPE_LABELS, toggleScope, tokenBody, validateToken } from './scopes';
import '@/assets/css/TokenForm.css';

export default function TokenForm({ onCreated }: { onCreated: (created: TokenCreated) => void }) {
  const create = useCreateToken();
  const [scopes, setScopes] = useState<Scope[]>(READ_SCOPES);
  const form = useEntityForm({
    initial: { name: '' },
    validate: (values) => validateToken(values.name, scopes),
    toBody: (values) => tokenBody(values.name, scopes),
    mutation: create,
    onSaved: (created) => {
      onCreated(created);
      create.reset();
      form.reset();
      setScopes(READ_SCOPES);
    },
  });
  const scopesError = form.errors.scopes;

  return (
    <form className="token-form card" onSubmit={form.handleSubmit} noValidate>
      <TextField label="Nom du jeton" required value={form.values.name} onChange={form.setField('name')} error={form.errors.name} hint="Par exemple « agent VPS »." />
      <fieldset className="token-form__scopes" aria-describedby={scopesError ? 'token-scopes-error' : undefined}>
        <legend className="token-form__legend">Droits accordés (au moins un obligatoire)</legend>
        {scopesError && (
          <p className="token-form__error" id="token-scopes-error" role="alert">
            {scopesError}
          </p>
        )}
        <div className="token-form__grid">
          {ALL_SCOPES.map((scope) => (
            <label className="scope-tile" key={scope}>
              <input
                className="scope-tile__input"
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={(event) => {
                  form.clearError('scopes');
                  setScopes((current) => toggleScope(current, scope, event.target.checked));
                }}
              />
              <span className="scope-tile__icon icon-pill icon-pill--sm">
                <Icon name={SCOPE_ICONS[scope]} size="sm" />
              </span>
              <span className="scope-tile__label">{SCOPE_LABELS[scope]}</span>
              <Icon name="Check" size="sm" className="scope-tile__mark" />
            </label>
          ))}
        </div>
      </fieldset>
      <FormFeedback
        errors={form.errors}
        unplaced={form.unplaced.filter((line) => !line.startsWith('scopes :'))}
        error={form.error}
        isSaved={false}
        savedMessage=""
      />
      <div>
        <Button type="submit" variant="primary" icon="Plus" pending={form.isPending} pendingLabel="Création…">
          Créer le jeton
        </Button>
      </div>
    </form>
  );
}
