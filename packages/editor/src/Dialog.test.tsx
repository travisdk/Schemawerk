// @vitest-environment jsdom
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

afterEach(cleanup);

function Harness({ onClose, onSubmit }: { onClose(): void; onSubmit?(): void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Åbn
      </button>
      <button type="button">Bagved</button>
      {open && (
        <Dialog
          labelledBy="title"
          onClose={() => {
            setOpen(false);
            onClose();
          }}
          {...(onSubmit ? { as: 'form' as const, onSubmit: () => onSubmit() } : {})}
        >
          <h2 id="title">Titel</h2>
          <input aria-label="Felt" />
          <button type="button">Gem</button>
        </Dialog>
      )}
    </>
  );
}

describe('Dialog', () => {
  it('har rollen dialog, er modal og er navngivet af titlen', () => {
    render(<Harness onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Åbn'));
    const dialog = screen.getByRole('dialog', { name: 'Titel' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
  });

  it('flytter fokus ind i dialogen når den åbnes', () => {
    render(<Harness onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Åbn'));
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('lukker med Escape, uanset hvor fokus er', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    fireEvent.click(screen.getByText('Åbn'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lukker ved klik på baggrunden, men ikke ved klik inde i dialogen', () => {
    const onClose = vi.fn();
    const { container } = render(<Harness onClose={onClose} />);
    fireEvent.click(screen.getByText('Åbn'));
    fireEvent.pointerDown(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(container.querySelector('.dmx-backdrop') as Element);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fokusfælde: Tab går fra sidste til første element i dialogen', async () => {
    const user = userEvent.setup();
    render(<Harness onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Åbn'));
    screen.getByRole('button', { name: 'Gem' }).focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Felt'));
  });

  it('fokusfælde: Shift+Tab fra første element går til sidste', async () => {
    const user = userEvent.setup();
    render(<Harness onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Åbn'));
    screen.getByLabelText('Felt').focus();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Gem' }));
  });

  it('fokus der flyttes ud af dialogen føres tilbage ind', () => {
    render(<Harness onClose={() => undefined} />);
    fireEvent.click(screen.getByText('Åbn'));
    screen.getByText('Bagved').focus();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('giver fokus tilbage til elementet der åbnede dialogen', () => {
    render(<Harness onClose={() => undefined} />);
    const opener = screen.getByText('Åbn');
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(document.activeElement).toBe(opener);
  });

  it('form-varianten sender submit til onSubmit', () => {
    const onSubmit = vi.fn();
    render(<Harness onClose={() => undefined} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByText('Åbn'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.tagName).toBe('FORM');
    fireEvent.submit(dialog);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
