'use client';

import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Company } from '@/lib/api/types';
import { companyToValues, validateCompany, valuesToCompany } from './form';
import { useSaveCompany } from './hooks';
import '@/assets/css/EntityForm.css';

interface CompanyFormProps {
  company?: Company;
  onSaved?: (company: Company) => void;
  cancelHref?: string;
}

export default function CompanyForm({ company, onSaved, cancelHref }: CompanyFormProps) {
  const mutation = useSaveCompany(company?.id);
  const form = useEntityForm({
    initial: companyToValues(company),
    validate: validateCompany,
    toBody: valuesToCompany,
    mutation,
    onSaved,
    conflictField: 'name',
  });
  const { values, setField, errors } = form;

  return (
    <form className="entity-form" onSubmit={form.handleSubmit} noValidate>
      <TextField label="Nom" required value={values.name} onChange={setField('name')} error={errors.name} />
      <TextField label="Secteur" value={values.sector} onChange={setField('sector')} error={errors.sector} />
      <TextField label="Ville" value={values.city} onChange={setField('city')} error={errors.city} />
      <TextField label="Site web" type="url" value={values.website} onChange={setField('website')} error={errors.website} hint="Adresse complète, avec https://" />
      <TextField label="Taille" value={values.size} onChange={setField('size')} error={errors.size} />
      <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} />
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={form.isSaved} savedMessage="Entreprise enregistrée." />
      <div className="entity-form__actions">
        <Button type="submit" variant="primary" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
        {cancelHref && <Link href={cancelHref}>Annuler</Link>}
      </div>
    </form>
  );
}
