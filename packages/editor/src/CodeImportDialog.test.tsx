// @vitest-environment jsdom
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  CodeImportAnalysis,
  CodeImportOptions,
  CodeImportService,
  SourceFile,
} from '@schemawerk/core';
import { CodeImportDialog } from './CodeImportDialog';
import { t } from './messages';
import type { PlatformServices } from './platform';

afterEach(cleanup);

const FILES: SourceFile[] = [
  { path: 'App/Db.cs', text: '' },
  { path: 'App/Migrations/Snap.cs', text: '' },
  { path: 'App/App.csproj', text: '' },
  { path: 'Directory.Build.props', text: '' },
];

function setup(
  analysis: Partial<CodeImportAnalysis> = {},
  outlineOf: CodeImportService['outline'] = async () => ({
    types: [],
    projects: [],
    solution: null,
    warnings: [],
    focus: 'domain',
    hasEfModel: false,
  }),
) {
  const imported = vi.fn(async (_files: readonly SourceFile[], _options: CodeImportOptions) => ({
    document: {} as never,
    warnings: [] as string[],
  }));
  const service: CodeImportService = {
    languages: [{ id: 'csharp', label: 'C#', extensions: ['cs'] }],
    projectExtensions: ['csproj', 'props', 'targets'],
    solutionFiles: { extensions: ['sln', 'slnx'], names: ['package.json'] },
    outline: outlineOf,
    analyze: async () => ({
      files: { csharp: 2, typescript: 0 },
      hasDbContext: true,
      hasModelSnapshot: true,
      ...analysis,
    }),
    import: imported,
    efSourceOf: () => null,
    classChoicesOf: () => null,
    update: async () => ({ document: {} as never, changes: [], warnings: [] }),
  };
  const request = vi.fn(async () => ({ files: FILES }));
  const platform = { openSourceFiles: request } as unknown as PlatformServices;
  render(
    <CodeImportDialog
      service={service}
      platform={platform}
      onImport={async () => true}
      onClose={() => undefined}
    />,
  );
  return { imported, request };
}

async function chooseFolder() {
  fireEvent.click(screen.getByRole('button', { name: t('code.chooseFolder') }));
  await screen.findByTestId('code-summary');
}

describe('CodeImportDialog: kilden til EF Core-modellen', () => {
  it('ModelSnapshot er forvalgt med en forklaring, og DbContext kan stadig vælges', async () => {
    const { imported } = setup();
    await chooseFolder();
    fireEvent.click(screen.getByLabelText(t('code.erDiagram')));
    const snapshot = screen.getByLabelText(t('code.efSnapshot')) as HTMLInputElement;
    expect(snapshot.checked).toBe(true);
    expect(screen.getByText(t('code.efSourceHint'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalled());
    expect(imported.mock.calls[0]?.[1]).toMatchObject({ target: 'er', efSource: 'snapshot' });

    fireEvent.click(screen.getByLabelText(t('code.efContext')));
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalledTimes(2));
    expect(imported.mock.calls[1]?.[1]).toMatchObject({ efSource: 'context' });
  });

  it('uden ModelSnapshot er DbContext forvalgt', async () => {
    const { imported } = setup({ hasModelSnapshot: false });
    await chooseFolder();
    fireEvent.click(screen.getByLabelText(t('code.erDiagram')));
    expect(screen.queryByLabelText(t('code.efSnapshot'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalled());
    expect(imported.mock.calls[0]?.[1]).toMatchObject({ efSource: 'context' });
  });
});

describe('CodeImportDialog: projektfiler', () => {
  it('hentes sammen med kildefilerne, vises ikke som mapper, og sendes altid med', async () => {
    const { imported, request } = setup();
    await chooseFolder();
    expect(request).toHaveBeenCalledWith({
      mode: 'directory',
      extensions: ['cs', 'csproj', 'props', 'targets', 'sln', 'slnx'],
      names: ['package.json'],
    });
    // Mappevalget hører til ER-diagrammet; klassediagrammet vælger i træet.
    fireEvent.click(screen.getByLabelText(t('code.erDiagram')));
    expect(screen.getByLabelText(/^App \(/)).toBeTruthy();
    expect(screen.queryByLabelText(/Directory\.Build\.props/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/^App \(/));
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalled());
    const sent = imported.mock.calls[0]?.[0] ?? [];
    expect(sent.map((f) => f.path)).toEqual(['App/App.csproj', 'Directory.Build.props']);
  });
});

describe('CodeImportDialog: fokus', () => {
  const outline = vi.fn(async (_files: readonly SourceFile[], options: CodeImportOptions) => ({
    types: [
      { name: 'Order', path: ['App', 'Domain'], role: null, selected: true },
      {
        name: 'PlaceOrder',
        path: ['App', 'Commands'],
        role: 'message' as const,
        selected: Boolean(options.filter?.roles?.includes('message')),
      },
    ],
    projects: ['App'],
    solution: null,
    warnings: [],
    focus: options.filter?.focus ?? ('ef' as const),
    hasEfModel: true,
  }));
  const more = () => screen.getByTestId('code-more') as HTMLDetailsElement;
  const radio = (focus: 'ef' | 'domain') =>
    screen.getByLabelText(t(`code.focus.${focus}`)) as HTMLInputElement;

  it('datamodellen er forvalgt, og resten er foldet sammen', async () => {
    localStorage.clear();
    const { imported } = setup({}, outline);
    await chooseFolder();
    await screen.findByTestId('code-more');
    expect(radio('ef').checked).toBe(true);
    expect(more().open).toBe(false);
    expect(screen.queryByText(t('code.noEfModel'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalled());
    expect(imported.mock.calls[0]?.[1].filter?.focus).toBeUndefined();
  });

  it('uden en EF Core-model siger dialogen, at domænemodellen bruges', async () => {
    localStorage.clear();
    setup({ hasDbContext: false });
    await chooseFolder();
    expect(await screen.findByText(t('code.noEfModel'))).toBeTruthy();
    expect(screen.queryByLabelText(t('code.focus.ef'))).toBeNull();
    expect(radio('domain').checked).toBe(true);
    expect(more().open).toBe(false);
  });

  it('valgene under «Flere valg» huskes pr. mappe, og så er sektionen åben', async () => {
    localStorage.clear();
    const { imported } = setup({}, outline);
    await chooseFolder();
    await screen.findByTestId('code-more');
    fireEvent.click(radio('domain'));
    fireEvent.click(await screen.findByLabelText(`${t('code.role.message')} (1)`));
    fireEvent.click(screen.getByLabelText('App/Domain'));
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(imported).toHaveBeenCalled());
    const filter = { focus: 'domain', roles: ['message'], exclude: ['App/Domain'] };
    expect(imported.mock.calls[0]?.[1].filter).toMatchObject(filter);

    cleanup();
    const again = setup({}, outline);
    await chooseFolder();
    await screen.findByTestId('code-more');
    expect(radio('domain').checked).toBe(true);
    expect(more().open).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: t('import.import') }));
    await waitFor(() => expect(again.imported).toHaveBeenCalled());
    expect(again.imported.mock.calls[0]?.[1].filter).toMatchObject(filter);
  });
});
