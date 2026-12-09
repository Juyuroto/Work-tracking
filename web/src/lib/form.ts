import type { FieldErrors } from './api/errors.ts';

export function optionalText(value: string): string | undefined {
  const text = value.trim();
  return text === '' ? undefined : text;
}

export function optionalId(value: string): number | undefined {
  const id = Number(value);
  return value !== '' && Number.isInteger(id) && id > 0 ? id : undefined;
}

export function pickEnum<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

export function requiredErrors<T extends object>(values: T, names: (keyof T & string)[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const name of names) {
    const value = values[name];
    if (typeof value !== 'string' || value.trim() === '') errors[name] = 'Ce champ est obligatoire.';
  }
  return errors;
}
