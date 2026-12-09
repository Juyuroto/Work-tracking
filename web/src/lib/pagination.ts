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

const MAX_PAGES = 20;

export async function collectPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<CursorPage<T>>,
  maxPages = MAX_PAGES,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const result = await fetchPage(cursor);
    items.push(...result.items);
    if (result.next_cursor === null) break;
    cursor = result.next_cursor;
  }
  return items;
}
