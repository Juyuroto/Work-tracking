import type { FieldErrors } from '../../lib/api/errors.ts';
import { optionalId, optionalText, pickEnum, requiredErrors } from '../../lib/form.ts';
import type { Interaction, InteractionCreate, InteractionKind } from '@/lib/api/types.ts';

export interface InteractionValues {
  application_id: string;
  contact_id: string;
  happened_on: string;
  kind: string;
  summary: string;
}

export const INTERACTION_KINDS: InteractionKind[] = ['mail', 'appel', 'entretien', 'salon', 'autre'];

export function emptyInteraction(today: string, applicationId = '', contactId = ''): InteractionValues {
  return { application_id: applicationId, contact_id: contactId, happened_on: today, kind: 'mail', summary: '' };
}

export function interactionToValues(interaction: Interaction): InteractionValues {
  return {
    application_id: String(interaction.application_id),
    contact_id: interaction.contact_id === undefined ? '' : String(interaction.contact_id),
    happened_on: interaction.happened_on,
    kind: interaction.kind,
    summary: interaction.summary ?? '',
  };
}

export function valuesToInteraction(values: InteractionValues): InteractionCreate {
  return {
    application_id: optionalId(values.application_id) ?? 0,
    contact_id: optionalId(values.contact_id),
    happened_on: values.happened_on.trim(),
    kind: pickEnum(values.kind, INTERACTION_KINDS, 'mail'),
    summary: optionalText(values.summary),
  };
}

export function validateInteraction(values: InteractionValues): FieldErrors {
  return requiredErrors(values, ['application_id', 'happened_on']);
}
