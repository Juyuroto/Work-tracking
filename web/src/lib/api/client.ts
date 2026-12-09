import createClient from 'openapi-fetch';
import type { paths } from './schema';

// Les chemins du contrat sont déjà complets (/api/v1/...) : base vide dans le navigateur.
// Côté serveur (Node), fetch exige une URL absolue, lue dans l'environnement.
const baseUrl = typeof window === 'undefined' ? process.env.API_BASE_URL : '';

export const api = createClient<paths>({ baseUrl });
