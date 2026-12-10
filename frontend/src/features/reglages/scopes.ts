import type { FieldErrors } from '../../lib/api/errors.ts';
import type { Scope, TokenCreate } from '@/lib/api/types.ts';
import type { IconName } from '@/lib/icons.ts';

export const ALL_SCOPES: Scope[] = ['offers:read', 'offers:write', 'profile:read', 'runs:write', 'applications:read'];

export const READ_SCOPES: Scope[] = ALL_SCOPES.filter((scope) => scope.endsWith(':read'));

export const SCOPE_LABELS: Record<Scope, string> = {
  'offers:read': 'Lire les offres',
  'offers:write': 'Créer et modifier les offres',
  'profile:read': 'Lire le profil',
  'runs:write': 'Enregistrer les passages de l’agent',
  'applications:read': 'Lire les candidatures',
};

export const SCOPE_ICONS: Record<Scope, IconName> = {
  'offers:read': 'Search',
  'offers:write': 'Pencil',
  'profile:read': 'UserRound',
  'runs:write': 'Bot',
  'applications:read': 'Kanban',
};

export function toggleScope(selected: Scope[], scope: Scope, checked: boolean): Scope[] {
  return ALL_SCOPES.filter((item) => (item === scope ? checked : selected.includes(item)));
}

export function tokenBody(name: string, selected: Scope[]): TokenCreate {
  return { name: name.trim(), scopes: ALL_SCOPES.filter((scope) => selected.includes(scope)) };
}

export function validateToken(name: string, selected: Scope[]): FieldErrors {
  const errors: FieldErrors = {};
  if (name.trim() === '') errors.name = 'Ce champ est obligatoire.';
  if (selected.length === 0) errors.scopes = 'Choisissez au moins un droit.';
  return errors;
}
