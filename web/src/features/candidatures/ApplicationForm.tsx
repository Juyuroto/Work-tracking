'use client';

import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import SelectField from '@/components/ui/SelectField';
import TextField from '@/components/ui/TextField';
import { useState } from 'react';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Application } from '@/lib/api/types';
import { APPLICATION_KIND_LABELS, APPLICATION_STATUS_LABELS, options } from '@/lib/labels';
import { applicationToValues, emptyApplication, validateApplication, valuesToApplication, withLiveFields } from './form';
import { useSaveApplication } from './hooks';
import '@/assets/css/EntityForm.css';

interface ApplicationFormProps {
  application?: Application;
  defaultCompanyId?: string;
  onSaved?: (application: Application) => void;
  cancelHref?: string;
}

export default function ApplicationForm({ application, defaultCompanyId = '', onSaved, cancelHref }: ApplicationFormProps) {
  const companies = useAllCompanies();
  const mutation = useSaveApplication(application?.id);
  const [initialValues] = useState(() => (application ? applicationToValues(application) : emptyApplication(defaultCompanyId)));
  const form = useEntityForm({
    initial: initialValues,
    validate: validateApplication,
    toBody: (values) =>
      application
        ? valuesToApplication(withLiveFields(values, initialValues, application), application.offer_id)
        : valuesToApplication(values),
    mutation,
    onSaved,
  });
  const { values, setField, errors } = form;
  const hasNoCompany = !companies.isPending && (companies.data ?? []).length === 0;

  if (hasNoCompany) {
    return (
      <p>
        Une candidature est rattachée à une entreprise : <Link href="/entreprises/nouvelle">créez d’abord une entreprise</Link>.
      </p>
    );
  }

  return (
    <form className="entity-form" onSubmit={form.handleSubmit} noValidate>
      <TextField label="Intitulé du poste" required value={values.title} onChange={setField('title')} error={errors.title} />
      <SelectField
        label="Entreprise"
        required
        placeholder={companies.isPending ? 'Chargement…' : 'Choisir une entreprise'}
        value={values.company_id}
        onChange={setField('company_id')}
        error={errors.company_id}
        options={(companies.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
      />
      <SelectField label="Type" value={values.kind} onChange={setField('kind')} error={errors.kind} options={options(APPLICATION_KIND_LABELS)} />
      {!application && (
        <SelectField label="Statut" value={values.status} onChange={setField('status')} error={errors.status} options={options(APPLICATION_STATUS_LABELS)} />
      )}
      <TextField label="Lien de l’offre" type="url" value={values.url} onChange={setField('url')} error={errors.url} hint="Adresse complète, avec https://" />
      <TextField label="Date d’envoi" type="date" value={values.applied_on} onChange={setField('applied_on')} error={errors.applied_on} />
      <TextField label="Version du CV" value={values.cv_version} onChange={setField('cv_version')} error={errors.cv_version} />
      <TextField label="Prochaine action" value={values.next_action} onChange={setField('next_action')} error={errors.next_action} />
      <TextField label="Date de la prochaine action" type="date" value={values.next_action_on} onChange={setField('next_action_on')} error={errors.next_action_on} />
      <TextField label="Lettre de motivation" multiline value={values.cover_letter} onChange={setField('cover_letter')} error={errors.cover_letter} />
      <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} />
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={form.isSaved} savedMessage="Candidature enregistrée." />
      <div className="entity-form__actions">
        <Button type="submit" variant="primary" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
        {cancelHref && <Link href={cancelHref}>Annuler</Link>}
      </div>
    </form>
  );
}
