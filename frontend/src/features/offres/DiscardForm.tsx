'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import Notice from '@/components/ui/Notice';
import { errorMessage, isApiError } from '@/lib/api/errors';
import { buildDiscardReason, DISCARD_PRESETS } from './discard';
import '@/assets/css/DiscardForm.css';

interface DiscardFormProps {
  id: string;
  title: string;
  isPending: boolean;
  error: unknown;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}

export default function DiscardForm({ id, title, isPending, error, onSubmit, onCancel }: DiscardFormProps) {
  const [preset, setPreset] = useState('');
  const [detail, setDetail] = useState('');
  const [reasonError, setReasonError] = useState<string>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = buildDiscardReason(preset, detail);
    if (!reason) {
      setReasonError(preset ? 'Précisez la raison.' : 'Choisissez ou saisissez une raison.');
      return;
    }
    setReasonError(undefined);
    onSubmit(reason);
  }

  const serverError = isApiError(error) ? (error.fields.reason ?? errorMessage(error)) : error ? errorMessage(error) : undefined;

  return (
    <form id={id} className="discard-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="discard-form__presets">
        <legend className="discard-form__legend">
          <Icon name="EyeOff" size="sm" />
          Raison de l’écart pour « {title} »
        </legend>
        <div className="discard-form__choices">
          {DISCARD_PRESETS.map((label) => (
            <label className="discard-form__choice" key={label}>
              <input
                className="discard-form__radio"
                type="radio"
                name="preset"
                value={label}
                checked={preset === label}
                onChange={() => setPreset(label)}
              />
              <Icon name="Check" size="sm" className="discard-form__tick" />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Précision (facultative sauf pour « Autre »)" icon="Pencil" error={reasonError}>
        {(props) => (
          <input {...props} className="control" value={detail} onChange={(event) => setDetail(event.target.value)} />
        )}
      </Field>
      {serverError && <Notice tone="danger">{serverError}</Notice>}
      <div className="discard-form__actions">
        <Button type="submit" variant="danger-solid" icon="X" pending={isPending} pendingLabel="Écartement…">
          Confirmer l’écart
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
