/**
 * Story 19: names of the screenshot files that travel next to the prompt. The prompt text and the
 * shared files use the same names, so the reader can match each image to its observation.
 */
import { shortRef } from '../db';
import type { ScreenshotAttachment } from '../types';

/** File name for a shared screenshot: the original name, else "<ref>-<n>.<ext>". */
export function screenshotFileName(ref: string, index: number, fileName: string | null, mimeType: string): string {
  if (fileName && fileName.trim()) return fileName.trim();
  const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
  return `${ref}-${index + 1}.${ext}`;
}

/**
 * Unique file name per attachment id, in the given observation order. A repeated name (two
 * "IMG_0001.png" on different observations) gets the observation ref in front.
 */
export function screenshotNames(observationIds: string[], attachments: Record<string, ScreenshotAttachment[]>): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const oid of observationIds) {
    (attachments[oid] ?? []).forEach((a, i) => {
      let name = screenshotFileName(shortRef(oid), i, a.fileName, a.mimeType);
      if (used.has(name)) name = `${shortRef(oid)}-${name}`;
      let n = 2;
      const base = name;
      while (used.has(name)) name = base.replace(/(\.[^.]+)?$/, (ext) => `-${n++}${ext}`);
      used.add(name);
      out.set(a.id, name);
    });
  }
  return out;
}
