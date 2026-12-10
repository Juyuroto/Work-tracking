import type { FieldErrors } from '../../lib/api/errors.ts';
import { optionalText, requiredErrors } from '../../lib/form.ts';
import { safeHttpUrl } from '../../lib/url.ts';
import type { Company, CompanyCreate } from '@/lib/api/types.ts';

export interface CompanyValues {
  name: string;
  sector: string;
  city: string;
  website: string;
  size: string;
  notes: string;
}

export const EMPTY_COMPANY: CompanyValues = { name: '', sector: '', city: '', website: '', size: '', notes: '' };

export function companyToValues(company?: Company): CompanyValues {
  if (!company) return { ...EMPTY_COMPANY };
  return {
    name: company.name,
    sector: company.sector ?? '',
    city: company.city ?? '',
    website: company.website ?? '',
    size: company.size ?? '',
    notes: company.notes ?? '',
  };
}

export function valuesToCompany(values: CompanyValues): CompanyCreate {
  return {
    name: values.name.trim(),
    sector: optionalText(values.sector),
    city: optionalText(values.city),
    website: optionalText(values.website),
    size: optionalText(values.size),
    notes: optionalText(values.notes),
  };
}

export function validateCompany(values: CompanyValues): FieldErrors {
  const errors = requiredErrors(values, ['name']);
  const website = values.website.trim();
  if (website !== '' && !safeHttpUrl(website)) errors.website = 'Adresse complète, avec https://';
  return errors;
}
