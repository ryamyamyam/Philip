/** Story 19: the prompt and its screenshots leave the QA tool together, under matching names. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareFiles } from './browser';
import { screenshotNames } from './prompt/files';
import { buildDevelopmentPrompt } from './prompt/template';
import type { Observation, ScreenshotAttachment } from './types';

const att = (id: string, observationId: string, fileName: string | null): ScreenshotAttachment =>
  ({ id, observationId, projectId: 'p', fileName, mimeType: 'image/png', size: 1000, width: 1179, height: 2556, description: null, aiAnalysis: null, createdAt: 0 }) as unknown as ScreenshotAttachment;

const obs = (id: string, text: string): Observation => ({
  id, projectId: 'p', userId: null, title: text, feature: '', type: 'other', originalText: text, rawTranscript: null, captureMethod: 'text',
  description: '', actualBehavior: '', expectedBehavior: '', proposedSolution: '', priority: null, status: 'new', tags: [], notes: '',
  technicalContext: null, aiAnalysis: null, aiFields: [], attachmentCount: 2, promptIds: [], archivedAt: null, archivedByPromptId: null, createdAt: 0, updatedAt: 0,
});

afterEach(() => vi.unstubAllGlobals());

describe('Story 19: screenshot names', () => {
  it('keeps original names, numbers unnamed ones and makes repeats unique', () => {
    const names = screenshotNames(['a1', 'b2'], {
      a1: [att('x', 'a1', 'IMG_1.png'), att('y', 'a1', null)],
      b2: [att('z', 'b2', 'IMG_1.png')],
    });
    expect(names.get('x')).toBe('IMG_1.png');
    expect(names.get('y')).toMatch(/-2\.png$/);
    expect(names.get('z')).not.toBe('IMG_1.png');
    expect(new Set(names.values()).size).toBe(3);
  });

  it('the prompt says the screenshots are attached and lists the shared file names', () => {
    const o = obs('obs-1', 'Charts look odd');
    const text = buildDevelopmentPrompt({
      app: { appName: 'Philip', projectName: 'Philip' },
      observations: [o],
      groups: [{ key: 'solo', label: 'Charts', reason: '', observationIds: [o.id] }] as never,
      attachments: { [o.id]: [att('x', o.id, 'IMG_7434.png'), att('y', o.id, null)] },
    });
    expect(text).toContain('attached alongside this prompt');
    expect(text).toContain('Screenshot 1: IMG_7434.png');
    expect(text).toMatch(/Screenshot 2: OBS-[A-Z0-9]+-2\.png/);
    expect(text).not.toContain('not part of this text');
  });
});

describe('Story 19: one share sheet', () => {
  const files = () => [new File(['# prompt'], 'p.md', { type: 'text/markdown' }), new File([new Uint8Array(4)], 'IMG_1.png', { type: 'image/png' })];
  const stubDownloads = () => {
    const clicks: string[] = [];
    vi.stubGlobal('document', {
      createElement: () => ({ set download(n: string) { clicks.push(n); }, click() {}, remove() {}, href: '' }),
      body: { appendChild() {} },
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }));
    return clicks;
  };

  it('calls the share sheet synchronously, with the prompt and every screenshot', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    const pending = shareFiles(files(), 'Philip development prompt');
    // No await has happened yet: the call must already be inside the tap (iOS user activation).
    expect(share).toHaveBeenCalledTimes(1);
    expect((share.mock.calls[0]![0] as { files: File[] }).files.map((f) => f.name)).toEqual(['p.md', 'IMG_1.png']);
    expect(await pending).toBe('shared');
  });

  it('a blocked share sheet downloads every file and says so (never silent)', async () => {
    const clicks = stubDownloads();
    vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('no gesture', 'NotAllowedError')) });
    expect(await shareFiles(files(), 't')).toBe('blocked');
    expect(clicks).toEqual(['p.md', 'IMG_1.png']);
  });

  it('cancelling the sheet does nothing; no share support downloads', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')) });
    expect(await shareFiles(files(), 't')).toBe('cancelled');
    const clicks = stubDownloads();
    vi.stubGlobal('navigator', {});
    expect(await shareFiles(files(), 't')).toBe('downloaded');
    expect(clicks).toHaveLength(2);
  });
});
