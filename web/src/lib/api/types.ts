import type { components, paths } from './schema';

type Schemas = components['schemas'];

export type Offer = Schemas['Offer'];
export type OfferStatus = Schemas['OfferStatus'];
export type OfferKind = Schemas['OfferKind'];
export type OfferRemote = Schemas['OfferRemote'];
export type OfferPage = Schemas['OfferPage'];
export type Profile = Schemas['Profile'];
export type AgentRun = Schemas['AgentRun'];
export type AgentRunKind = Schemas['AgentRunKind'];
export type AgentRunStatus = Schemas['AgentRunStatus'];
export type AgentRunPage = Schemas['AgentRunPage'];
export type OffersQuery = NonNullable<paths['/api/v1/offers']['get']['parameters']['query']>;
export type AgentRunsQuery = NonNullable<paths['/api/v1/agent-runs']['get']['parameters']['query']>;
