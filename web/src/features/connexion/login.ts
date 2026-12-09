import { ApiError, errorMessage } from '../../lib/api/errors.ts';

export function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'Identifiants incorrects.';
  return errorMessage(error);
}
