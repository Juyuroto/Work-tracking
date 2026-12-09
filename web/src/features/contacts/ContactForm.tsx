'use client';

import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import SelectField from '@/components/ui/SelectField';
import TextField from '@/components/ui/TextField';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Contact } from '@/lib/api/types';
import { contactToValues, EMPTY_CONTACT, validateContact, valuesToContact } from './form';
import { useSaveContact } from './hooks';
import '@/assets/css/EntityForm.css';

interface ContactFormProps {
  contact?: Contact;
  defaultCompanyId?: string;
  onSaved?: (contact: Contact) => void;
  cancelHref?: string;
}

export default function ContactForm({ contact, defaultCompanyId = '', onSaved, cancelHref }: ContactFormProps) {
  const companies = useAllCompanies();
  const mutation = useSaveContact(contact?.id);
  const form = useEntityForm({
    initial: contact ? contactToValues(contact) : { ...EMPTY_CONTACT, company_id: defaultCompanyId },
    validate: validateContact,
    toBody: valuesToContact,
    mutation,
    onSaved,
  });
  const { values, setField, errors } = form;

  return (
    <form className="entity-form" onSubmit={form.handleSubmit} noValidate>
      <TextField label="Nom" required value={values.name} onChange={setField('name')} error={errors.name} />
      <SelectField
        label="Entreprise"
        placeholder={companies.isPending ? 'Chargement…' : 'Aucune entreprise'}
        value={values.company_id}
        onChange={setField('company_id')}
        error={errors.company_id}
        options={(companies.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
      />
      <TextField label="Poste" value={values.role} onChange={setField('role')} error={errors.role} />
      <TextField label="E-mail" type="email" autoComplete="email" value={values.email} onChange={setField('email')} error={errors.email} />
      <TextField label="Téléphone" type="tel" autoComplete="tel" value={values.phone} onChange={setField('phone')} error={errors.phone} />
      <TextField label="LinkedIn" type="url" value={values.linkedin} onChange={setField('linkedin')} error={errors.linkedin} hint="Adresse complète, avec https://" />
      <TextField label="Source" value={values.source} onChange={setField('source')} error={errors.source} hint="Où vous l’avez rencontré (salon, recommandation…)" />
      <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} />
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={form.isSaved} savedMessage="Contact enregistré." />
      <div className="entity-form__actions">
        <Button type="submit" variant="primary" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
        {cancelHref && <Link href={cancelHref}>Annuler</Link>}
      </div>
    </form>
  );
}
