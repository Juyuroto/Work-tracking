'use client';

import { useId } from 'react';
import Button from '@/components/ui/Button';
import FormFeedback from '@/components/ui/FormFeedback';
import Icon from '@/components/ui/Icon';
import SelectField from '@/components/ui/SelectField';
import TextField from '@/components/ui/TextField';
import { useEntityForm } from '@/hooks/useEntityForm';
import type { Application, Contact, Interaction } from '@/lib/api/types';
import { todayInParis } from '@/lib/format';
import { INTERACTION_KIND_LABELS } from '@/lib/labels';
import { INTERACTION_ICONS } from '@/lib/visual';
import { KIND_TONES } from './kinds';
import { INTERACTION_KINDS, emptyInteraction, interactionToValues, validateInteraction, valuesToInteraction } from './form';
import { useSaveInteraction } from './hooks';
import type { InteractionScope } from './hooks';
import '@/assets/css/InteractionForm.css';

interface InteractionFormProps {
  scope: InteractionScope;
  interaction?: Interaction;
  applications: Application[];
  contacts: Contact[];
  companyNames: Map<number, string>;
  onSaved: () => void;
  onCancel?: () => void;
  ariaLabel: string;
}

export default function InteractionForm({ scope, interaction, applications, contacts, companyNames, onSaved, onCancel, ariaLabel }: InteractionFormProps) {
  const kindName = useId();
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
    <form className="interaction-form" aria-label={ariaLabel} onSubmit={form.handleSubmit} noValidate>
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
      <TextField label="Date" icon="Calendar" type="date" required value={values.happened_on} onChange={setField('happened_on')} error={errors.happened_on} />
      <fieldset className="interaction-form__kinds interaction-form__wide">
        <legend className="interaction-form__legend">Type</legend>
        <div className="interaction-form__chips">
          {INTERACTION_KINDS.map((kind) => (
            <label key={kind} className={`interaction-chip tone-${KIND_TONES[kind]}`}>
              <input
                className="interaction-chip__input"
                type="radio"
                name={kindName}
                value={kind}
                checked={values.kind === kind}
                onChange={() => setField('kind')(kind)}
              />
              <span className="interaction-chip__face">
                <Icon name={INTERACTION_ICONS[kind]} />
                {INTERACTION_KIND_LABELS[kind]}
                <span className="interaction-chip__check">
                  <Icon name="Check" size="sm" />
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="interaction-form__wide">
        <TextField label="Résumé" icon="FileText" multiline value={values.summary} onChange={setField('summary')} error={errors.summary} />
      </div>
      <div className="interaction-form__wide">
        <FormFeedback errors={errors} unplaced={form.unplaced} error={form.error} isSaved={false} savedMessage="" />
      </div>
      <div className="interaction-form__actions interaction-form__wide">
        <Button type="submit" variant="primary" icon={interaction ? 'Save' : 'Plus'} pending={form.isPending} pendingLabel="Enregistrement…">
          {interaction ? 'Enregistrer l’échange' : 'Ajouter l’échange'}
        </Button>
        {onCancel && (
          <Button icon="X" onClick={onCancel}>
            Annuler
          </Button>
        )}
      </div>
    </form>
  );
}
