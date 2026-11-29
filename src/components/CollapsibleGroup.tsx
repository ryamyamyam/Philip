import { useId, useState, type ReactNode } from 'react';
import { openSettingsGroups, type GroupId } from '../lib/settingsGroups';

/**
 * A collapsible screen block (the design system's <details> panel; OBS-46BCAD, shared since Story 18).
 * Closed until tapped; an open group stays open while the app runs. The content is a region named by
 * the title. Something outside can open it by setting `open` on the element (e.g. the backup reminder).
 */
export function CollapsibleGroup({
  id,
  title,
  children,
  className = '',
  lazy = false,
}: {
  id: GroupId;
  title: string;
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
      </summary>
      <section className="pm-panel-body stack" aria-labelledby={headId}>
        {!lazy || open ? children : null}
      </section>
    </details>
  );
}
