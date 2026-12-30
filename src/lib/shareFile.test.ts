/** 0.40.6: the three outcomes of sharing a file have to be distinguishable in code, not only by eye. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareOrDownload } from './shareFile';

const file = () => new File(['a,b\n1,2\n'], 'philip-history-2026-12-31.csv', { type: 'text/csv' });

const real = globalThis.navigator;
const withNavigator = (n: unknown) => Object.defineProperty(globalThis, 'navigator', { value: n, configurable: true, writable: true });
afterEach(() => withNavigator(real));

describe('shareOrDownload', () => {
  it('reports shared when the share sheet accepts it, and writes no file', async () => {
    const down = vi.fn();
    withNavigator({ canShare: () => true, share: () => Promise.resolve() });
    expect(await shareOrDownload(file(), 'Philip backup', down)).toBe('shared');
    expect(down).not.toHaveBeenCalled();
  });

  it('reports cancelled when he dismisses the sheet, and writes no file', async () => {
    const down = vi.fn();
    withNavigator({ canShare: () => true, share: () => Promise.reject(new DOMException('cancelled', 'AbortError')) });
    expect(await shareOrDownload(file(), undefined, down)).toBe('cancelled');
    expect(down).not.toHaveBeenCalled();
  });

  it('reports downloaded when the share fails for a real reason, and writes the file', async () => {
    const down = vi.fn();
    // What his phone did: iOS refused a read-only save destination. Not an AbortError.
    withNavigator({ canShare: () => true, share: () => Promise.reject(new DOMException('unable to share', 'NotAllowedError')) });
    expect(await shareOrDownload(file(), undefined, down)).toBe('downloaded');
    expect(down).toHaveBeenCalledTimes(1);
  });

  it('reports downloaded when the browser cannot share at all', async () => {
    const down = vi.fn();
    withNavigator({});
    expect(await shareOrDownload(file(), undefined, down)).toBe('downloaded');
    expect(down).toHaveBeenCalledTimes(1);
  });

  it('reports downloaded when canShare refuses this file, without calling share', async () => {
    const down = vi.fn();
    const share = vi.fn();
    withNavigator({ canShare: () => false, share });
    expect(await shareOrDownload(file(), undefined, down)).toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
    expect(down).toHaveBeenCalledTimes(1);
  });

  it('passes the title through only when there is one', async () => {
    const share = vi.fn((_data: ShareData) => Promise.resolve());
    withNavigator({ canShare: () => true, share });
    await shareOrDownload(file(), 'Philip backup', vi.fn());
    expect(share.mock.calls[0]?.[0]).toMatchObject({ title: 'Philip backup' });
    await shareOrDownload(file(), undefined, vi.fn());
    expect(share.mock.calls[1]?.[0]).not.toHaveProperty('title');
  });
});
