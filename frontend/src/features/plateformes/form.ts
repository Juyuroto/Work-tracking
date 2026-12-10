import type { FieldErrors } from '../../lib/api/errors.ts';
import { optionalText, requiredErrors } from '../../lib/form.ts';
import { safeHttpUrl } from '../../lib/url.ts';

export interface PlatformValues {
  name: string;
  url: string;
  notes: string;
}

export interface PlatformLike {
  name: string;
  url?: string | undefined;
  notes?: string | undefined;
}

export const EMPTY_PLATFORM: PlatformValues = { name: '', url: '', notes: '' };

export function platformToValues(source?: PlatformLike): PlatformValues {
  if (!source) return { ...EMPTY_PLATFORM };
  return { name: source.name, url: source.url ?? '', notes: source.notes ?? '' };
}

export function valuesToCreate(values: PlatformValues) {
  return { name: values.name.trim(), url: optionalText(values.url), notes: optionalText(values.notes) };
}

export function valuesToUpdate(values: PlatformValues) {
  return { name: values.name.trim(), url: values.url.trim(), notes: values.notes.trim() };
}

export function validatePlatform(values: PlatformValues): FieldErrors {
  const errors = requiredErrors(values, ['name']);
  const url = values.url.trim();
  if (url !== '' && !safeHttpUrl(url)) errors.url = 'Adresse complète, avec https://';
  return errors;
}

export interface Move {
  id: number;
  position: number;
}

export function swapMoves(items: { id: number; position: number }[], index: number, direction: -1 | 1): Move[] | null {
  const current = items[index];
  const neighbour = items[index + direction];
  if (!current || !neighbour) return null;
  if (current.position === neighbour.position) return [{ id: current.id, position: neighbour.position + direction }];
  return [
    { id: current.id, position: neighbour.position },
    { id: neighbour.id, position: current.position },
  ];
}
