'use client';

import Button from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import FormFeedback from '@/components/ui/FormFeedback';
import Section from '@/components/ui/Section';
import SelectField from '@/components/ui/SelectField';
import TextField from '@/components/ui/TextField';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Contact } from '@/lib/api/types';
import { contactToValues, EMPTY_CONTACT, validateContact, valuesToContact } from './form';
import { useSaveContact } from './hooks';
import '@/assets/css/ContactForm.css';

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
    <form className="contact-form" onSubmit={form.handleSubmit} noValidate>
      <div className="contact-form__blocks">
        <div className="card">
          <Section title="Identité" icon="UserRound">
            <div className="contact-form__fields">
              <TextField label="Nom" icon="UserRound" required value={values.name} onChange={setField('name')} error={errors.name} />
              <TextField label="Poste" icon="Briefcase" value={values.role} onChange={setField('role')} error={errors.role} />
              <SelectField
                label="Entreprise"
                icon="Building2"
                placeholder={companies.isPending ? 'Chargement…' : 'Aucune entreprise'}
                value={values.company_id}
                onChange={setField('company_id')}
                error={errors.company_id}
                options={(companies.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
              />
            </div>
          </Section>
        </div>
        <div className="card">
          <Section title="Coordonnées" icon="Mail">
            <div className="contact-form__fields">
              <TextField label="E-mail" icon="Mail" type="email" autoComplete="email" value={values.email} onChange={setField('email')} error={errors.email} />
              <TextField label="Téléphone" icon="Phone" type="tel" autoComplete="tel" value={values.phone} onChange={setField('phone')} error={errors.phone} />
              <TextField label="LinkedIn" icon="Link" type="url" value={values.linkedin} onChange={setField('linkedin')} error={errors.linkedin} hint="Adresse complète, avec https://" />
            </div>
          </Section>
        </div>
        <div className="card">
          <Section title="Contexte" icon="FileText">
            <div className="contact-form__fields">
              <TextField label="Source" icon="MapPin" value={values.source} onChange={setField('source')} error={errors.source} hint="Où vous l’avez rencontré (salon, recommandation…)" />
              <TextField label="Notes" multiline value={values.notes} onChange={setField('notes')} error={errors.notes} />
            </div>
          </Section>
        </div>
      </div>
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={form.isSaved} savedMessage="Contact enregistré." />
      <div className="form-actions">
        <Button type="submit" variant="primary" icon="Save" pending={form.isPending} pendingLabel="Enregistrement…">
          Enregistrer
        </Button>
        {cancelHref && (
          <ButtonLink href={cancelHref} icon="X">
            Annuler
          </ButtonLink>
        )}
      </div>
    </form>
  );
}
