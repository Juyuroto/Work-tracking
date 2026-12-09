'use client';

import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import SelectField from '@/components/ui/SelectField';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Application, Contact, Interaction } from '@/lib/api/types';
import { todayInParis } from '@/lib/format';
import { INTERACTION_KIND_LABELS, options } from '@/lib/labels';
import { emptyInteraction, interactionToValues, validateInteraction, valuesToInteraction } from './form';
import { useSaveInteraction } from './hooks';
import type { InteractionScope } from './hooks';
import '@/assets/css/EntityForm.css';

interface InteractionFormProps {
  scope: InteractionScope;
  interaction?: Interaction;
  applications: Application[];
  contacts: Contact[];
  companyNames: Map<number, string>;
  onSaved: () => void;
  onCancel?: () => void;
}

export default function InteractionForm({ scope, interaction, applications, contacts, companyNames, onSaved, onCancel }: InteractionFormProps) {
  const mutation = useSaveInteraction(interaction?.id);
  const form = useEntityForm({
    initial: interaction
      ? interactionToValues(interaction)
      : emptyInteraction(
          todayInParis(),
          scope.applicationId === undefined ? '' : String(scope.applicationId),
          scope.contactId === undefined ? '' : String(scope.contactId),
        ),
    validate: validateInteraction,
    toBody: valuesToInteraction,
    mutation,
    onSaved,
  });
  const { values, setField, errors } = form;

  return (
    <form className="entity-form" onSubmit={form.handleSubmit} noValidate>
      {scope.applicationId === undefined && (
        <SelectField
          label="Candidature"
          required
          placeholder="Choisir une candidature"
          value={values.application_id}
          onChange={setField('application_id')}
          error={errors.application_id}
          options={applications.map((item) => ({ value: item.id, label: `${item.title} (${companyNames.get(item.company_id) ?? 'entreprise inconnue'})` }))}
        />
      )}
      {scope.contactId === undefined && (
        <SelectField
          label="Contact"
          placeholder="Aucun contact"
          value={values.contact_id}
          onChange={setField('contact_id')}
          error={errors.contact_id}
          options={contacts.map((item) => ({ value: item.id, label: item.name }))}
        />
      )}
      <TextField label="Date" type="date" required value={values.happened_on} onChange={setField('happened_on')} error={errors.happened_on} />
      <SelectField label="Type" value={values.kind} onChange={setField('kind')} error={errors.kind} options={options(INTERACTION_KIND_LABELS)} />
      <TextField label="Résumé" multiline value={values.summary} onChange={setField('summary')} error={errors.summary} />
      <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={false} savedMessage="" />
      <div className="entity-form__actions">
        <Button type="submit" variant="primary" pending={form.isPending} pendingLabel="Enregistrement…">
          {interaction ? 'Enregistrer l’échange' : 'Ajouter l’échange'}
        </Button>
        {onCancel && <Button onClick={onCancel}>Annuler</Button>}
      </div>
    </form>
  );
}
