import { HOME_ROUTE, LOGIN_ROUTE } from './session.ts';

export const NEXT_PARAM = 'suite';

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\\]/;

export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || UNSAFE.test(value)) return HOME_ROUTE;
  const pathname = value.split(/[?#]/, 1)[0] ?? value;
  if (pathname === LOGIN_ROUTE || pathname.startsWith(`${LOGIN_ROUTE}/`)) return HOME_ROUTE;
  return value;
}

export function loginUrl(pathWithSearch: string): string {
  const next = safeNextPath(pathWithSearch);
  return next === HOME_ROUTE ? LOGIN_ROUTE : `${LOGIN_ROUTE}?${NEXT_PARAM}=${encodeURIComponent(next)}`;
}
