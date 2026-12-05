// @vitest-environment jsdom
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettledValue } from './useSettledValue';

afterEach(() => vi.useRealTimers());

describe('useSettledValue', () => {
  it('skifter først når værdien har stået stille', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ value }) => useSettledValue(value, 100), {
      initialProps: { value: 1 },
    });
    rerender({ value: 2 });
    act(() => void vi.advanceTimersByTime(60));
    rerender({ value: 3 });
    act(() => void vi.advanceTimersByTime(60));
    expect(result.current).toBe(1);
    act(() => void vi.advanceTimersByTime(50));
    expect(result.current).toBe(3);
  });
});
