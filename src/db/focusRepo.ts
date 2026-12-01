/** Story 20 (D-043, PB-4.9): saves or clears the Focus setting on the training program. */
import { db, type PhilipDB } from './db';
import type { FocusSetting } from '../lib/training/focusSlots';

export async function saveFocus(setting: FocusSetting | null, database: PhilipDB = db): Promise<void> {
  // Dexie's update removes a key set to undefined: clearing brings back today's menu.
  await database.trainingProgram.update('me', { focus: setting ?? undefined, updatedAt: Date.now() });
}
