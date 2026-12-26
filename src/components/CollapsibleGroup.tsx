import { useId, useState, type ReactNode } from 'react';
import { openSettingsGroups, type GroupId } from '../lib/settingsGroups';

/**
 * A collapsible screen block (the design system's <details> panel; OBS-46BCAD, shared since Story 18).
 * Closed until tapped; an open group stays open while the app runs. The content is a region named by
 * the title. Something outside can open it by setting `open` on the element (e.g. the backup reminder).
 *
 * Story 40 (0.40.1): `summary` is a live line in the header, so a closed group still answers its own
 * question. It renders OUTSIDE the `lazy` gate on purpose -- a summary inside it would be exactly the
 * text a closed group cannot show. Keep it a plain string computed from data the screen already has:
 * a group whose numbers live in its lazy chunk gets no summary rather than pulling the chunk in.
 */
export function CollapsibleGroup({
  id,
  title,
  summary = null,
  children,
  className = '',
  lazy = false,
}: {
  id: GroupId;
  title: string;
  /** One short line shown in the header, open or closed. Null when there is nothing to say yet. */
  summary?: string | null;
  children: ReactNode;
  className?: string;
  /** Render the content only while open (heavy blocks like Progress estimation). */
  lazy?: boolean;
}) {
  const headId = useId();
  const [open, setOpen] = useState(() => openSettingsGroups.has(id));
  return (
    <details
      id={id}
      className={`pm-panel settings-group ${className}`.trim()}
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        setOpen(now);
        if (now) openSettingsGroups.add(id);
        else openSettingsGroups.delete(id);
      }}
    >
      <summary className="pm-panel-head">
        <h2 id={headId} className="pm-panel-title">
          {title}
        </h2>
        {summary ? (
          <span className="pm-panel-sum num" data-testid={`${id}-summary`}>
            {summary}
          </span>
        ) : null}
      </summary>
      <section className="pm-panel-body stack" aria-labelledby={headId}>
        {!lazy || open ? children : null}
      </section>
    </details>
  );
}
