// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { DiagramAction, EditorContext } from '@schemawerk/core';
import { groupDisabled } from './toolbar-items';

const action = (enabled: boolean): DiagramAction =>
  ({ id: String(enabled), label: '', isEnabled: () => enabled, run: () => null }) as DiagramAction;
const ctx = {} as EditorContext;

describe('grupper i værktøjslinjen', () => {
  it('en gruppe er slået fra, når ingen af dens handlinger kan bruges', () => {
    expect(groupDisabled([action(false), action(false)], ctx)).toBe(true);
  });

  it('en gruppe er slået til, når mindst én handling kan bruges', () => {
    expect(groupDisabled([action(false), action(true)], ctx)).toBe(false);
  });
});
