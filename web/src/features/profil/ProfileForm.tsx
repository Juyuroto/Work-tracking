'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import Field from '@/components/ui/Field';
import ListEditor from '@/components/ui/ListEditor';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import { ApiError, errorMessage } from '@/lib/api/errors';
import type { FieldErrors } from '@/lib/api/errors';
import type { Profile } from '@/lib/api/types';
import { formToProfile, profileToForm, unplacedErrors, validateForm } from './form';
import type { ProfileForm as ProfileFormState } from './form';
import { useSaveProfile } from './hooks';
import PeriodEditor from './PeriodEditor';
import '@/assets/css/ProfileForm.css';

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [form, setForm] = useState<ProfileFormState>(() => profileToForm(profile));
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const save = useSaveProfile();

  const serverErrors = save.error instanceof ApiError ? save.error.fields : {};
  const errors = Object.keys(clientErrors).length > 0 ? clientErrors : serverErrors;
  const unplaced = unplacedErrors(errors);

  function patch(changes: Partial<ProfileFormState>) {
    if (save.isSuccess) save.reset();
    setForm((current) => ({ ...current, ...changes }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const found = validateForm(form);
    setClientErrors(found);
    if (Object.keys(found).length === 0) save.mutate(formToProfile(form));
  }

  return (
    <form className="profile-form" onSubmit={handleSubmit} noValidate>
      <PeriodEditor periods={form.recherche} errors={errors} onChange={(recherche) => patch({ recherche })} />
      <ListEditor label="Domaines recherchés" itemLabel="Domaine" path="domaines" items={form.domaines} errors={errors} onChange={(domaines) => patch({ domaines })} />
      <ListEditor label="Technologies appréciées" itemLabel="Technologie" path="technos_plus" items={form.technosPlus} errors={errors} onChange={(technosPlus) => patch({ technosPlus })} />
      <ListEditor label="Lieux prioritaires" itemLabel="Lieu" path="lieux.prioritaires" items={form.prioritaires} errors={errors} onChange={(prioritaires) => patch({ prioritaires })} />
      <Checkbox label="Télétravail accepté" checked={form.remoteAccepte} onChange={(event) => patch({ remoteAccepte: event.target.checked })} />
      <Field label="Ailleurs" hint="Comment traiter les offres hors des lieux prioritaires." error={errors['lieux.ailleurs']}>
        {(props) => <input {...props} className="control" value={form.ailleurs} onChange={(event) => patch({ ailleurs: event.target.value })} />}
      </Field>
      <ListEditor label="Exclusions" itemLabel="Exclusion" path="exclusions" items={form.exclusions} errors={errors} onChange={(exclusions) => patch({ exclusions })} />
      <ListEditor label="Entreprises ciblées" itemLabel="Entreprise ciblée" path="entreprises_cibles" items={form.entreprisesCibles} errors={errors} onChange={(entreprisesCibles) => patch({ entreprisesCibles })} />
      <ListEditor label="Entreprises exclues" itemLabel="Entreprise exclue" path="entreprises_exclues" items={form.entreprisesExclues} errors={errors} onChange={(entreprisesExclues) => patch({ entreprisesExclues })} />
      <Field label="Seuil de notification" hint="Score minimum (0 à 100) pour qu’une offre soit signalée." error={errors.score_min_notification}>
        {(props) => (
          <input
            {...props}
            className="control profile-form__score"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            value={form.scoreMin}
            onChange={(event) => patch({ scoreMin: event.target.value })}
          />
        )}
      </Field>

      {save.isError && !(save.error instanceof ApiError && save.error.status === 422) && <Notice tone="danger">{errorMessage(save.error)}</Notice>}
      {Object.keys(errors).length > 0 && (
        <Notice tone="danger">
          <p>Le profil n’a pas été enregistré : corrigez les champs signalés.</p>
          {unplaced.length > 0 && (
            <ul>
              {unplaced.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
      <LiveRegion>{save.isSuccess && <Notice tone="success">Profil enregistré.</Notice>}</LiveRegion>
      <div>
        <Button type="submit" variant="primary" pending={save.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
