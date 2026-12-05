// @vitest-environment jsdom
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TextImport } from '@schemawerk/core';
import { ImportChoiceDialog } from './ImportChoiceDialog';
import { t } from './messages';

afterEach(cleanup);

const formats: TextImport[] = ['Markdown', 'PlantUML'].map((label) => ({
  id: label.toLowerCase(),
  label,
  extensions: ['txt'],
  import: () => {
    throw new Error('not used');
  },
}));

describe('ImportChoiceDialog', () => {
  it('viser ét valg pr. kandidat og vælger den klikkede', () => {
    const onChoose = vi.fn();
    render(<ImportChoiceDialog candidates={formats} onChoose={onChoose} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Markdown' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'PlantUML' }));
    expect(onChoose).toHaveBeenCalledWith(formats[1]);
  });

  it('lukker uden valg med annullér', () => {
    const onChoose = vi.fn();
    const onClose = vi.fn();
    render(<ImportChoiceDialog candidates={formats} onChoose={onChoose} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: t('import.cancel') }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });
});
