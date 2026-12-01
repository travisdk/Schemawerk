// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFileWatcher } from './file-watch';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createFileWatcher', () => {
  it('melder en ændring først når samme tekst ses to gange, og ikke egne skrivninger', async () => {
    let content = 'a';
    const watcher = createFileWatcher(async () => content, 100);
    const seen: string[] = [];
    watcher.remember('/f', 'a');
    const stop = watcher.watch('/f', (t) => seen.push(t));
    await vi.advanceTimersByTimeAsync(300);
    expect(seen).toEqual([]);
    content = 'half';
    await vi.advanceTimersByTimeAsync(100);
    content = 'whole';
    await vi.advanceTimersByTimeAsync(100);
    expect(seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(seen).toEqual(['whole']);
    watcher.remember('/f', 'mine');
    content = 'mine';
    await vi.advanceTimersByTimeAsync(500);
    expect(seen).toEqual(['whole']);
    stop();
    content = 'later';
    await vi.advanceTimersByTimeAsync(500);
    expect(seen).toEqual(['whole']);
  });

  it('overlever at filen er væk et øjeblik', async () => {
    let content: string | null = 'a';
    const watcher = createFileWatcher(async () => {
      if (content === null) throw new Error('væk');
      return content;
    }, 100);
    const seen: string[] = [];
    watcher.watch('/f', (t) => seen.push(t));
    await vi.advanceTimersByTimeAsync(100);
    content = null;
    await vi.advanceTimersByTimeAsync(300);
    content = 'b';
    await vi.advanceTimersByTimeAsync(300);
    expect(seen).toEqual(['b']);
  });
});
