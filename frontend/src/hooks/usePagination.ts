import { useCallback, useEffect, useMemo, useState } from 'react';
import { PAGE_SIZE_OPTIONS } from '@/components/ui/Table';

const STORAGE_PREFIX = 'obkds-page-size:';

/** Remembered "Rows per page" for one list (a convenience only; falls back to the default). */
function readSize(key: string | undefined, fallback: number): number {
  if (!key) return fallback;
  try {
    const n = Number(localStorage.getItem(STORAGE_PREFIX + key));
    return PAGE_SIZE_OPTIONS.includes(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Page size + current page for a list, remembered per list (`key`). Changing the page size or
 * any value in `resetOn` (search text, filters...) goes back to page 1.
 */
export function usePageState(key?: string, defaultSize = 20, resetOn: unknown[] = []) {
  const [page, setPage] = useState(1);
  const [pageSize, setSize] = useState(() => readSize(key, defaultSize));
  const setPageSize = useCallback(
    (size: number) => {
      setSize(size);
      setPage(1);
      try {
        if (key) localStorage.setItem(STORAGE_PREFIX + key, String(size));
      } catch {
        /* storage unavailable — ignore */
      }
    },
    [key],
  );
  const resetKey = JSON.stringify(resetOn);
  useEffect(() => setPage(1), [resetKey]);
  return { page, setPage, pageSize, setPageSize };
}

/** Pagination done in the browser for endpoints that return the whole list. */
export function usePagination<T>(items: T[] | undefined, key?: string, defaultSize = 10, resetOn: unknown[] = []) {
  const state = usePageState(key, defaultSize, resetOn);
  const { page, pageSize, setPage } = state;
  const total = items?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // e.g. the last item on the last page was resolved -> stay on a page that exists
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages, setPage]);
  const current = Math.min(page, pages);
  const pageItems = useMemo(() => (items ?? []).slice((current - 1) * pageSize, current * pageSize), [items, current, pageSize]);
  return { ...state, page: current, total, pageItems };
}
