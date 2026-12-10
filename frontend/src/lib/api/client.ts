import createClient from 'openapi-fetch';
import type { paths } from './schema';
import { loginUrl } from '@/lib/next-path';

const LOGIN_PATH = '/api/v1/auth/login';

export const api = createClient<paths>({ baseUrl: '' });

api.use({
  onResponse({ response, schemaPath }) {
    if (typeof window !== 'undefined' && response.status === 401 && schemaPath !== LOGIN_PATH) {
      window.location.href = loginUrl(window.location.pathname + window.location.search);
    }
  },
});
