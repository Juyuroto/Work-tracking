import { errorMessage, isApiError } from '../../lib/api/errors.ts';

export function loginErrorMessage(error: unknown): string {
  if (isApiError(error) && error.status === 401) return 'Identifiants incorrects.';
  return errorMessage(error);
}
