import createClient from 'openapi-fetch';
import type { paths } from './schema';

const baseUrl = typeof window === 'undefined' ? process.env.API_BASE_URL : '';

export const api = createClient<paths>({ baseUrl });
