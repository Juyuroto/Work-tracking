import type { OfferKind, OfferStatus, OffersQuery } from '@/lib/api/types.ts';

export type OfferSort = 'score' | 'recent';

export interface OfferFilters {
  status: OfferStatus | '';
  kind: OfferKind | '';
  minScore: number;
  q: string;
  sort: OfferSort;
}

export const PAGE_SIZE = 20;

export const DEFAULT_FILTERS: OfferFilters = { status: 'nouvelle', kind: '', minScore: 0, q: '', sort: 'score' };

export const MIN_SCORE_CHOICES = [0, 50, 60, 70, 80, 90];

const STATUSES: OfferStatus[] = ['nouvelle', 'retenue', 'ecartee', 'expiree'];
const KINDS: OfferKind[] = ['stage', 'alternance'];
const SORTS: OfferSort[] = ['score', 'recent'];

function pick<T extends string>(value: FormDataEntryValue | null, allowed: T[]): T | '' {
  return allowed.find((item) => item === value) ?? '';
}

export function filtersFromForm(data: FormData): OfferFilters {
  const minScore = Number.parseInt(String(data.get('min_score') ?? ''), 10);
  return {
    status: pick(data.get('status'), STATUSES),
    kind: pick(data.get('kind'), KINDS),
    minScore: Number.isInteger(minScore) ? Math.min(100, Math.max(0, minScore)) : 0,
    q: String(data.get('q') ?? '').trim(),
    sort: pick(data.get('sort'), SORTS) || 'score',
  };
}

export function offersQuery(filters: OfferFilters, cursor?: string): OffersQuery {
  const query: OffersQuery = { sort: filters.sort, limit: PAGE_SIZE };
  if (filters.status) query.status = filters.status;
  if (filters.kind) query.kind = filters.kind;
  if (filters.minScore > 0) query.min_score = filters.minScore;
  if (filters.q) query.q = filters.q;
  if (cursor) query.cursor = cursor;
  return query;
}

export function countLabel(count: number, hasMore: boolean): string {
  if (count === 0) return 'Aucune offre ne correspond à ces filtres.';
  const plural = count > 1 ? 's' : '';
  return `${count} offre${plural} affichée${plural}${hasMore ? ', d’autres sont disponibles' : ''}.`;
}

export function activeFilterCount(filters: OfferFilters): number {
  return [
    filters.q !== '',
    filters.kind !== '',
    filters.minScore > 0,
    filters.status !== DEFAULT_FILTERS.status,
    filters.sort !== DEFAULT_FILTERS.sort,
  ].filter(Boolean).length;
}
