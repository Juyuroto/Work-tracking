import createClient from 'openapi-fetch';
import type { paths } from './schema';
import { LOGIN_ROUTE } from '@/lib/session';

const LOGIN_PATH = '/api/v1/auth/login';

export const api = createClient<paths>({ baseUrl: '' });

api.use({
  onResponse({ response, schemaPath }) {
    if (typeof window !== 'undefined' && response.status === 401 && schemaPath !== LOGIN_PATH) {
      window.location.href = LOGIN_ROUTE;
    }
  },
});
