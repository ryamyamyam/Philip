import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { DIALOG_ROWS, paginate } from '../lib/dialogPages';

export interface DialogPages {
  ref: React.RefObject<HTMLParagraphElement | null>;
  pages: string[];
  page: number;
  /** True while a page follows this one. */
  hasMore: boolean;
  next: () => void;
}

/**
 * Story 35 (D-058): cuts Philip's line into pages that fit DIALOG_ROWS rows at the current width.
 *
 * Measuring happens on the real paragraph inside a layout effect: each candidate is written into it
 * and its scrollHeight read, then the node is put back exactly as React left it, all before paint.
 * Re-measuring is keyed to the element's width, so Dynamic Type and rotation re-page while the
 * height changes caused by measuring never feed back into the observer.
 */
export function useDialogPages(text: string | null): DialogPages {
  const ref = useRef<HTMLParagraphElement>(null);
  const widthRef = useRef(-1);
  const [pages, setPages] = useState<string[]>(text == null ? [] : [text]);
  const [page, setPage] = useState(0);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el || text == null) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
    if (!Number.isFinite(lineHeight) || lineHeight <= 0) return;
    const cap = lineHeight * DIALOG_ROWS + 1;
    const shown = el.textContent;
    const fits = (s: string) => {
      el.textContent = s;
      return el.scrollHeight <= cap;
    };
    const next = paginate(text, fits);
    el.textContent = shown;
    setPages((cur) => (cur.length === next.length && cur.every((p, i) => p === next[i]) ? cur : next));
    setPage(0);
  }, [text]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || text == null) {
      setPages(text == null ? [] : [text]);
      setPage(0);
      return;
    }
    widthRef.current = el.clientWidth;
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const w = ref.current?.clientWidth ?? -1;
      if (w === widthRef.current) return;
      widthRef.current = w;
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, measure]);

  const next = useCallback(() => setPage((p) => (p + 1 < pages.length ? p + 1 : 0)), [pages.length]);
  return { ref, pages, page, hasMore: page + 1 < pages.length, next };
}
