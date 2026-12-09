import { useState } from 'react';
import type { FormEvent } from 'react';
import { isApiError } from '@/lib/api/errors';
import type { FieldErrors } from '@/lib/api/errors';

interface MutationLike<Body, Data> {
  mutate: (body: Body, options?: { onSuccess?: (data: Data) => void }) => void;
  reset: () => void;
  isPending: boolean;
  isSuccess: boolean;
  error: unknown;
}

interface EntityFormOptions<Values extends object, Body, Data> {
  initial: Values;
  validate: (values: Values) => FieldErrors;
  toBody: (values: Values) => Body;
  mutation: MutationLike<Body, Data>;
  onSaved?: (data: Data) => void;
  conflictField?: keyof Values & string;
}

export function useEntityForm<Values extends object, Body, Data>({
  initial,
  validate,
  toBody,
  mutation,
  onSaved,
  conflictField,
}: EntityFormOptions<Values, Body, Data>) {
  const [values, setValues] = useState<Values>(initial);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const serverErrors: FieldErrors = isApiError(mutation.error) ? { ...mutation.error.fields } : {};
  if (conflictField && isApiError(mutation.error) && mutation.error.status === 409) {
    serverErrors[conflictField] = mutation.error.detail ?? 'Cette valeur existe déjà.';
  }
  const errors = Object.keys(clientErrors).length > 0 ? clientErrors : serverErrors;
  const unplaced = Object.entries(errors)
    .filter(([field]) => !(field in values))
    .map(([field, message]) => `${field} : ${message}`);

  function clearError(name: string) {
    setClientErrors((current) => {
      if (!(name in current)) return current;
      const rest = { ...current };
      delete rest[name];
      return rest;
    });
  }

  function setField(name: keyof Values & string) {
    return (value: string) => {
      if (mutation.isSuccess) mutation.reset();
      clearError(name);
      setValues((current) => ({ ...current, [name]: value }));
    };
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.reset();
    const found = validate(values);
    setClientErrors(found);
    if (Object.keys(found).length === 0) mutation.mutate(toBody(values), { onSuccess: onSaved });
  }

  function reset() {
    setValues(initial);
    setClientErrors({});
  }

  return { values, setField, clearError, reset, errors, unplaced, handleSubmit, isPending: mutation.isPending, isSaved: mutation.isSuccess, error: mutation.error };
}
