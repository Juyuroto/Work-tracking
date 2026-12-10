import type { FieldErrors } from '../../lib/api/errors.ts';
import { optionalId, optionalText, requiredErrors } from '../../lib/form.ts';
import { safeHttpUrl } from '../../lib/url.ts';
import type { Contact, ContactCreate } from '@/lib/api/types.ts';

export interface ContactValues {
  company_id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  linkedin: string;
  source: string;
  notes: string;
}

export const EMPTY_CONTACT: ContactValues = {
  company_id: '',
  name: '',
  role: '',
  email: '',
  phone: '',
  linkedin: '',
  source: '',
  notes: '',
};

export function contactToValues(contact?: Contact): ContactValues {
  if (!contact) return { ...EMPTY_CONTACT };
  return {
    company_id: contact.company_id === undefined ? '' : String(contact.company_id),
    name: contact.name,
    role: contact.role ?? '',
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    linkedin: contact.linkedin ?? '',
    source: contact.source ?? '',
    notes: contact.notes ?? '',
  };
}

export function valuesToContact(values: ContactValues): ContactCreate {
  return {
    company_id: optionalId(values.company_id),
    name: values.name.trim(),
    role: optionalText(values.role),
    email: optionalText(values.email),
    phone: optionalText(values.phone),
    linkedin: optionalText(values.linkedin),
    source: optionalText(values.source),
    notes: optionalText(values.notes),
  };
}

export function validateContact(values: ContactValues): FieldErrors {
  const errors = requiredErrors(values, ['name']);
  const email = values.email.trim();
  if (email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Adresse e-mail invalide';
  const linkedin = values.linkedin.trim();
  if (linkedin !== '' && !safeHttpUrl(linkedin)) errors.linkedin = 'Adresse complète, avec https://';
  return errors;
}
