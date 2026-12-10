import type { FieldErrors } from '../../lib/api/errors.ts';
import { optionalId, optionalText, pickEnum, requiredErrors } from '../../lib/form.ts';
import { APPLICATION_STATUSES } from '../../lib/labels.ts';
import { safeHttpUrl } from '../../lib/url.ts';
import type { Application, ApplicationCreate, ApplicationKind } from '@/lib/api/types.ts';

export interface ApplicationValues {
  company_id: string;
  title: string;
  kind: string;
  status: string;
  url: string;
  applied_on: string;
  next_action: string;
  next_action_on: string;
  cv_version: string;
  cover_letter: string;
  notes: string;
}

export const APPLICATION_KINDS: ApplicationKind[] = ['stage', 'alternance', 'cdi', 'cdd', 'autre'];

export function emptyApplication(companyId = ''): ApplicationValues {
  return {
    company_id: companyId,
    title: '',
    kind: 'stage',
    status: 'a_postuler',
    url: '',
    applied_on: '',
    next_action: '',
    next_action_on: '',
    cv_version: '',
    cover_letter: '',
    notes: '',
  };
}

export function applicationToValues(application: Application): ApplicationValues {
  return {
    company_id: String(application.company_id),
    title: application.title,
    kind: application.kind,
    status: application.status,
    url: application.url ?? '',
    applied_on: application.applied_on ?? '',
    next_action: application.next_action ?? '',
    next_action_on: application.next_action_on ?? '',
    cv_version: application.cv_version ?? '',
    cover_letter: application.cover_letter ?? '',
    notes: application.notes ?? '',
  };
}

export function valuesToApplication(values: ApplicationValues, offerId?: number): ApplicationCreate {
  return {
    company_id: optionalId(values.company_id) ?? 0,
    offer_id: offerId,
    title: values.title.trim(),
    kind: pickEnum(values.kind, APPLICATION_KINDS, 'stage'),
    status: pickEnum(values.status, APPLICATION_STATUSES, 'a_postuler'),
    url: optionalText(values.url),
    applied_on: optionalText(values.applied_on),
    next_action: optionalText(values.next_action),
    next_action_on: optionalText(values.next_action_on),
    cv_version: optionalText(values.cv_version),
    cover_letter: optionalText(values.cover_letter),
    notes: optionalText(values.notes),
  };
}

export function withLiveFields(values: ApplicationValues, initial: ApplicationValues, live: Application): ApplicationValues {
  return {
    ...values,
    status: live.status,
    applied_on: values.applied_on === initial.applied_on ? (live.applied_on ?? '') : values.applied_on,
  };
}

export function validateApplication(values: ApplicationValues): FieldErrors {
  const errors = requiredErrors(values, ['title', 'company_id']);
  const url = values.url.trim();
  if (url !== '' && !safeHttpUrl(url)) errors.url = 'Adresse complète, avec https://';
  return errors;
}
