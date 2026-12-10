import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { Offer, OfferPage } from '@/lib/api/types';
import { flattenPages, nextPageParam } from '@/lib/pagination';
import { offersQuery } from './filters';
import type { OfferFilters } from './filters';

const OFFERS_LIST_KEY = ['offers', 'list'];

export function useOffers(filters: OfferFilters) {
  const query = useInfiniteQuery({
    queryKey: [...OFFERS_LIST_KEY, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/offers', { params: { query: offersQuery(filters, pageParam) } })),
    getNextPageParam: nextPageParam,
  });
  return { ...query, offers: flattenPages(query.data?.pages) };
}

export function useOffer(id: number) {
  return useQuery({
    queryKey: ['offers', 'detail', id],
    queryFn: () => unwrap(api.GET('/api/v1/offers/{id}', { params: { path: { id } } })),
  });
}

function replaceOffer(queryClient: QueryClient, offer: Offer) {
  queryClient.setQueryData(['offers', 'detail', offer.id], offer);
  queryClient.setQueriesData<InfiniteData<OfferPage>>({ queryKey: OFFERS_LIST_KEY }, (data) =>
    data && {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (item.id === offer.id ? offer : item)),
      })),
    },
  );
  void queryClient.invalidateQueries({ queryKey: OFFERS_LIST_KEY, refetchType: 'none' });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['applications'] });
}

export function useRetainOffer(offerId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(api.POST('/api/v1/offers/{id}/retain', { params: { path: { id: offerId } } })),
    onSuccess: ({ offer }) => replaceOffer(queryClient, offer),
    onError: () => void queryClient.invalidateQueries({ queryKey: ['offers'] }),
  });
}

export function useDiscardOffer(offerId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(api.POST('/api/v1/offers/{id}/discard', { params: { path: { id: offerId } }, body: { reason } })),
    onSuccess: (offer) => replaceOffer(queryClient, offer),
    onError: () => void queryClient.invalidateQueries({ queryKey: ['offers'] }),
  });
}
