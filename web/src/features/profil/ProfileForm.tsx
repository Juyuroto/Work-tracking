'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import ListEditor from '@/components/ui/ListEditor';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import ScoreRing from '@/components/ui/ScoreRing';
import { scoreLevel } from '@/lib/score.ts';
import { errorMessage, isApiError } from '@/lib/api/errors';
import type { FieldErrors } from '@/lib/api/errors';
import type { Profile } from '@/lib/api/types';
import { formToProfile, profileToForm, unplacedErrors, validateForm } from './form';
import type { ProfileForm as ProfileFormState } from './form';
import { useSaveProfile } from './hooks';
import PeriodEditor from './PeriodEditor';
import ProfileCard from './ProfileCard';
import ProfileSummary, { parseScore } from './ProfileSummary';
import SwitchField from './SwitchField';
import ChipList from './ChipList';
import '@/assets/css/ProfileForm.css';

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [form, setForm] = useState<ProfileFormState>(() => profileToForm(profile));
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const save = useSaveProfile();

  const serverErrors = isApiError(save.error) ? save.error.fields : {};
  const errors = Object.keys(clientErrors).length > 0 ? clientErrors : serverErrors;
  const unplaced = unplacedErrors(errors);
  const score = parseScore(form.scoreMin);
  const level = scoreLevel(score);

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
      <ProfileSummary form={form} />
      <div className="grid-cards profile-form__grid">
        <ProfileCard title="Périodes recherchées" icon="CalendarRange" tone="warning" wide>
          <PeriodEditor periods={form.recherche} errors={errors} onChange={(recherche) => patch({ recherche })} />
        </ProfileCard>
        <ProfileCard title="Domaines" icon="Target" tone="info">
          <ChipList items={form.domaines} tone="accent" />
          <ListEditor label="Domaines recherchés" itemLabel="Domaine" path="domaines" items={form.domaines} errors={errors} onChange={(domaines) => patch({ domaines })} />
        </ProfileCard>
        <ProfileCard title="Technologies" icon="Wrench" tone="accent">
          <ChipList items={form.technosPlus} tone="accent" />
          <ListEditor label="Technologies appréciées" itemLabel="Technologie" path="technos_plus" items={form.technosPlus} errors={errors} onChange={(technosPlus) => patch({ technosPlus })} />
        </ProfileCard>
        <ProfileCard title="Lieux" icon="MapPin" tone="success">
          <ChipList items={form.prioritaires} tone="success" />
          <ListEditor label="Lieux prioritaires" itemLabel="Lieu" path="lieux.prioritaires" items={form.prioritaires} errors={errors} onChange={(prioritaires) => patch({ prioritaires })} />
          <SwitchField label="Télétravail accepté" checked={form.remoteAccepte} onChange={(event) => patch({ remoteAccepte: event.target.checked })} />
        </ProfileCard>
        <ProfileCard title="Ailleurs" icon="Globe" tone="neutral">
          <Field label="Ailleurs" hint="Comment traiter les offres hors des lieux prioritaires." error={errors['lieux.ailleurs']}>
            {(props) => <input {...props} className="control" value={form.ailleurs} onChange={(event) => patch({ ailleurs: event.target.value })} />}
          </Field>
        </ProfileCard>
        <ProfileCard title="Exclusions" icon="CircleX" tone="danger">
          <ChipList items={form.exclusions} tone="danger" />
          <ListEditor label="Exclusions" itemLabel="Exclusion" path="exclusions" items={form.exclusions} errors={errors} onChange={(exclusions) => patch({ exclusions })} />
        </ProfileCard>
        <ProfileCard title="Entreprises ciblées" icon="Building2" tone="success">
          <ChipList items={form.entreprisesCibles} tone="success" avatar />
          <ListEditor label="Entreprises ciblées" itemLabel="Entreprise ciblée" path="entreprises_cibles" items={form.entreprisesCibles} errors={errors} onChange={(entreprisesCibles) => patch({ entreprisesCibles })} />
        </ProfileCard>
        <ProfileCard title="Entreprises exclues" icon="EyeOff" tone="danger">
          <ChipList items={form.entreprisesExclues} tone="danger" avatar />
          <ListEditor label="Entreprises exclues" itemLabel="Entreprise exclue" path="entreprises_exclues" items={form.entreprisesExclues} errors={errors} onChange={(entreprisesExclues) => patch({ entreprisesExclues })} />
        </ProfileCard>
        <ProfileCard title="Seuil de notification" icon="Bell" tone="warning">
          <div className="profile-form__threshold">
            <ScoreRing score={score} size="lg" />
            <p className="profile-form__level">
              <Icon name={level.icon} size="sm" />
              {level.label}
            </p>
          </div>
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
        </ProfileCard>
      </div>

      {save.isError && !(isApiError(save.error) && save.error.status === 422) && <Notice tone="danger">{errorMessage(save.error)}</Notice>}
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
      <div className="form-actions">
        <Button type="submit" variant="primary" icon="Save" pending={save.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
