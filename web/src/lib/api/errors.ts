export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  status: number;
  detail: string | undefined;
  fields: FieldErrors;
  retryAfter: number | undefined;

  constructor(status: number, title: string, detail?: string, fields: FieldErrors = {}, retryAfter?: number) {
    super(title);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.fields = fields;
    this.retryAfter = retryAfter;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFields(errors: unknown): FieldErrors {
  const fields: FieldErrors = {};
  if (!Array.isArray(errors)) return fields;
  for (const item of errors) {
    if (!isRecord(item) || typeof item.field !== 'string' || typeof item.message !== 'string') continue;
    if (!(item.field in fields)) fields[item.field] = item.message;
  }
  return fields;
}

function parseRetryAfter(header: string | null | undefined): number | undefined {
  if (!header) return undefined;
  const seconds = Number.parseInt(header, 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

export function parseProblem(status: number, body: unknown, retryAfterHeader?: string | null): ApiError {
  const problem = isRecord(body) ? body : {};
  const title = typeof problem.title === 'string' ? problem.title : `HTTP ${status}`;
  const detail = typeof problem.detail === 'string' ? problem.detail : undefined;
  return new ApiError(status, title, detail, parseFields(problem.errors), parseRetryAfter(retryAfterHeader));
}

export function errorsUnder(errors: FieldErrors, path: string): string[] {
  const prefix = `${path}.`;
  return Object.entries(errors)
    .filter(([field]) => field === path || field.startsWith(prefix))
    .map(([, message]) => message);
}

export function errorMessage(error: unknown): string {
  if (!isApiError(error)) return 'Une erreur est survenue. Réessayez.';
  switch (error.status) {
    case 401:
      return 'Votre session a expiré. Reconnectez-vous.';
    case 403:
      return 'Action non autorisée.';
    case 404:
      return 'Élément introuvable.';
    case 422:
      return 'Certains champs sont invalides.';
    case 429:
      return error.retryAfter
        ? `Trop de requêtes. Réessayez dans ${error.retryAfter} s.`
        : 'Trop de requêtes. Réessayez dans un instant.';
  }
  if (error.status >= 500) return 'Erreur du serveur. Réessayez plus tard.';
  return error.detail ?? error.message;
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof Error && error.name === 'ApiError' && typeof (error as Partial<ApiError>).status === 'number' && isRecord((error as Partial<ApiError>).fields);
}

export function isNotFound(error: unknown): boolean {
  return isApiError(error) && error.status === 404;
}
