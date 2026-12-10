import { DEFAULT_FILTERS, filtersFromForm, MIN_SCORE_CHOICES } from './filters.ts';
import type { OfferFilters } from './filters.ts';

interface ParamsReader {
  get(name: string): string | null;
}

const ALL_STATUSES = 'tous';

export function filtersFromParams(params: ParamsReader): OfferFilters {
  const statut = params.get('statut');
  const data = new FormData();
  data.set('status', statut ?? DEFAULT_FILTERS.status);
  data.set('kind', params.get('type') ?? '');
  data.set('min_score', params.get('score') ?? '');
  data.set('q', params.get('q') ?? '');
  data.set('sort', params.get('tri') ?? '');
  const filters = filtersFromForm(data);
  return {
    ...filters,
    status: statut === ALL_STATUSES ? '' : filters.status || DEFAULT_FILTERS.status,
    minScore: MIN_SCORE_CHOICES.includes(filters.minScore) ? filters.minScore : 0,
  };
}

export function filtersToParams(filters: OfferFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.status !== DEFAULT_FILTERS.status) params.set('statut', filters.status || ALL_STATUSES);
  if (filters.kind) params.set('type', filters.kind);
  if (filters.minScore > 0) params.set('score', String(filters.minScore));
  if (filters.sort !== DEFAULT_FILTERS.sort) params.set('tri', filters.sort);
  return params;
}
