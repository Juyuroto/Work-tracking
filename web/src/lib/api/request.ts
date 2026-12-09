import { parseProblem } from '@/lib/api/errors';

interface Result<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await request;
  if (!response.ok) throw parseProblem(response.status, error, response.headers.get('Retry-After'));
  return data as T;
}
