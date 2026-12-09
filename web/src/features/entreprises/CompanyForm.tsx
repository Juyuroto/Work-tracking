'use client';

import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import FormFeedback from '@/components/ui/FormFeedback';
import Section from '@/components/ui/Section';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Company } from '@/lib/api/types';
import { companyToValues, validateCompany, valuesToCompany } from './form';
import { useSaveCompany } from './hooks';
import '@/assets/css/CompanyForm.css';

interface CompanyFormProps {
  company?: Company;
  onSaved?: (company: Company) => void;
  cancelHref?: string;
  onCancel?: () => void;
}

export default function CompanyForm({ company, onSaved, cancelHref, onCancel }: CompanyFormProps) {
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
    <form className="company-form" onSubmit={form.handleSubmit} noValidate>
      <div className="company-form__sections">
        <div className="card">
          <Section title="Identité" icon="Building2">
            <TextField label="Nom" icon="Building2" required value={values.name} onChange={setField('name')} error={errors.name} />
            <TextField label="Secteur" icon="Briefcase" value={values.sector} onChange={setField('sector')} error={errors.sector} />
            <TextField label="Taille" icon="Users" value={values.size} onChange={setField('size')} error={errors.size} />
          </Section>
        </div>
        <div className="card">
          <Section title="Lieu et web" icon="Globe">
            <TextField label="Ville" icon="MapPin" value={values.city} onChange={setField('city')} error={errors.city} />
            <TextField label="Site web" icon="Link" type="url" value={values.website} onChange={setField('website')} error={errors.website} hint="Adresse complète, avec https://" />
          </Section>
        </div>
        <div className="card">
          <Section title="Notes" icon="FileText">
            <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} />
          </Section>
        </div>
      </div>
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={form.isSaved} savedMessage="Entreprise enregistrée." />
      <div className="form-actions">
        {cancelHref && (
          <ButtonLink href={cancelHref} variant="secondary" icon="X">
            Annuler
          </ButtonLink>
        )}
        {onCancel && (
          <Button icon="X" onClick={onCancel}>
            Annuler
          </Button>
        )}
        <Button type="submit" variant="primary" icon="Save" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
