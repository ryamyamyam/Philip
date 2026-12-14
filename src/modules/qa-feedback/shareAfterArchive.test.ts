/** Story 27: the screenshots stay with a prompt after its observations are archived. */
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { QaFeedbackDB } from './db';
import { addAttachments, archiveForPrompt, createObservation, ensureDefaultProject, savePrompt } from './repository';
import { loadPromptScreenshots } from './prompt/shareFiles';

const png = (bytes = 10) => new Blob([new Uint8Array(bytes)], { type: 'image/png' });

describe('Story 27: share files come from the prompt, not the selection', () => {
  it('generate → archive → share still has every screenshot, in prompt order, with its file name', async () => {
    const db = new QaFeedbackDB(`qa-s27-${Date.now()}`);
    await db.open();
    const project = await ensureDefaultProject(db, 'philip', 'Philip');
    const a = await createObservation(db, project.id, { originalText: 'Drop to 100 is not a drop' });
    const b = await createObservation(db, project.id, { originalText: 'No screenshot here' });
    const c = await createObservation(db, project.id, { originalText: 'Description seems off' });
    await addAttachments(db, project.id, a.id, [{ blob: png(), fileName: 'IMG_7588.png' }]);
    await addAttachments(db, project.id, c.id, [{ blob: png(), fileName: 'IMG_7631.png' }, { blob: png(12) }]);
    const p = await savePrompt(db, project.id, { observationIds: [a.id, b.id, c.id], content: 'x', mode: 'template' });

    const archived = await archiveForPrompt(db, project.id, p.id);
    expect(archived).toHaveLength(3);

    const r = await loadPromptScreenshots(db, project.id, p.observationIds);
    expect(r.missing).toBe(0);
    expect(r.files.map((f) => f.name)).toEqual(['IMG_7588.png', 'IMG_7631.png', expect.stringMatching(/-2\.png$/)]);
    expect(r.files.every((f) => f.type === 'image/png')).toBe(true);
  });

  it('counts an attachment whose image is gone as missing instead of dropping it silently', async () => {
    const db = new QaFeedbackDB(`qa-s27b-${Date.now()}`);
    await db.open();
    const project = await ensureDefaultProject(db, 'philip', 'Philip');
    const a = await createObservation(db, project.id, { originalText: 'x' });
    const [att] = await addAttachments(db, project.id, a.id, [{ blob: png(), fileName: 'one.png' }]);
    await db.files.clear();
    const r = await loadPromptScreenshots(db, project.id, [a.id]);
    expect(r.files).toHaveLength(0);
    expect(r.missing).toBe(1);
    expect(att).toBeTruthy();
  });
});
