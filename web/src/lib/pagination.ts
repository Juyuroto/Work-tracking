export interface CursorPage<T> {
  items: T[];
  next_cursor: string | null;
}

export function nextPageParam<T>(lastPage: CursorPage<T>): string | undefined {
  return lastPage.next_cursor ?? undefined;
}

export function flattenPages<T>(pages: CursorPage<T>[] | undefined): T[] {
  return pages?.flatMap((page) => page.items) ?? [];
}
