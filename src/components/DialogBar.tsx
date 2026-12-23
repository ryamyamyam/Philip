import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useDialogPages } from '../hooks/useDialogPages';

export interface DialogBarProps {
  /** Name plate ("Philip"). Omit for plain text — errors, safety and data messages stay plain. */
  speaker?: string;
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  /** Announce changes (role=status). Leave off when a parent region already announces. */
  live?: boolean;
  className?: string;
  /** Anchor for Philip's tour (T-010). */
  tourAnchor?: string;
  /** Philip's face, shown before the text (decorative). */
  portrait?: ReactNode;
  /** Story 35: opt out of paging (toasts dismiss themselves, so a half-read toast would lose text). */
  unpaged?: boolean;
}

/**
 * Full-width dark strip where Philip speaks, styled like a game prompt (D-022). No ▼ caret: on a
 * static line it read as "tap to continue" (owner feedback, Nov 5); only the tour shows one.
 *
 * Story 35 (D-058): a line longer than two rows is cut into pages and the whole box becomes "tap to
 * continue", with a caret while a page follows. The caret is back because here it means exactly what
 * it looks like. The action button stays on every page and sits above the tap layer, so it is never
 * hidden behind a page the owner has not reached yet. Paging needs plain text, so a bar given markup
 * is left whole. The paged paragraph is the accessible text too: the caret button is in the
 * accessibility tree, so a screen reader advances the box the same way everyone else does.
 */
export function DialogBar({ speaker, children, action, live = false, className, tourAnchor, portrait, unpaged = false }: DialogBarProps) {
  const text = !unpaged && typeof children === 'string' ? children : null;
  const { ref, pages, page, hasMore, next } = useDialogPages(text);
  const paged = text !== null && pages.length > 1;
  const shown = paged ? pages[page] : children;
  return (
    <div
      className={`pm-dialog${speaker ? ' pm-dialog-voiced' : ''}${portrait ? ' pm-dialog-with-portrait' : ''}${className ? ` ${className}` : ''}`}
      role={live ? 'status' : undefined}
      aria-live={live ? 'polite' : undefined}
      data-tour={tourAnchor}
    >
      {speaker && <span className="pm-dialog-speaker">{speaker}</span>}
      {portrait}
      <p ref={ref} className="pm-dialog-text">
        {shown}
      </p>
      {paged && hasMore ? (
        <button type="button" className="pm-dialog-next" onClick={next} aria-label={t('dialog.more')}>
          <span className="pm-dialog-caret" aria-hidden="true" />
        </button>
      ) : null}
      {action ? (
        <button type="button" className="btn btn-sm pm-dialog-action" onClick={action.onClick}>
          {action.label}
          <span aria-hidden="true"> ▸</span>
        </button>
      ) : null}
    </div>
  );
}
