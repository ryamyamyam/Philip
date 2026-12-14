/**
 * Story 27: the screenshot files a prompt's share sheet carries. Kept out of repository.ts so the QA
 * tool's always-loaded part stays as small as it was (this loads with the prompt builder).
 */
import type { QaFeedbackDB } from '../db';
import type { ScreenshotAttachment } from '../types';
import { getAttachmentBlob, listAttachments } from '../repository';
import { screenshotNames } from './files';

export interface PromptScreenshots {
  files: File[];
  /** Attachments listed on the prompt's observations whose image could not be read. */
  missing: number;
}

/**
 * OBS (Story 27): the files that travel with a prompt, read from the prompt's own observation list.
 * It never depends on the Inbox selection: archiving after Generate empties the selection, which used
 * to leave the share sheet with the text only. Order and names match the prompt text (screenshotNames).
 */
export async function loadPromptScreenshots(db: QaFeedbackDB, projectId: string, observationIds: string[]): Promise<PromptScreenshots> {
  const lists: Record<string, ScreenshotAttachment[]> = {};
  for (const id of observationIds) lists[id] = await listAttachments(db, projectId, id);
  const names = screenshotNames(observationIds, lists);
  const files: File[] = [];
  let missing = 0;
  for (const id of observationIds) {
    for (const a of lists[id] ?? []) {
      const blob = await getAttachmentBlob(db, projectId, a.id);
      if (blob) files.push(new File([blob], names.get(a.id) ?? a.id, { type: a.mimeType }));
      else missing++;
    }
  }
  return { files, missing };
}
