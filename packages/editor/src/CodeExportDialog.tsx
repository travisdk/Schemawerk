// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useMemo, useState } from 'react';
import {
  createZip,
  type CodeExportService,
  type CodeOption,
  type DiagramDocument,
} from '@schemawerk/core';
import type { PlatformServices } from './platform';
import { errorText } from './errors';
import { CodeExportPreview } from './CodeExportPreview';
import { t } from './messages';

interface Props {
  readonly service: CodeExportService;
  readonly diagramType: string;
  readonly doc: DiagramDocument;
  readonly platform: PlatformServices;
  onClose(): void;
}

type Settings = Record<string, string | boolean>;

/** Start-værdierne for generatorens indstillinger. */
function defaultsOf(options: readonly CodeOption[]): Settings {
  return Object.fromEntries(options.map((o) => [o.id, o.default]));
}

function OptionField({
  option,
  value,
  onChange,
}: {
  option: CodeOption;
  value: string | boolean;
  onChange(v: string | boolean): void;
}) {
  const id = useId();
  if (option.kind === 'boolean') {
    return (
      <label>
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        {option.label}
      </label>
    );
  }
  if (option.kind === 'text') {
    return (
      <label>
        {option.label}
        <input
          id={id}
          type="text"
          className="dmx-code-text"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }
  return (
    <label>
      {option.label}
      <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
        {option.choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// Over 60 linjer og kompleksitet bevidst: dialogen samler valg, generering og handlinger om samme
// tilstand; en opdeling ville sende tilstanden rundt mellem flere filer.
/** Eksport af kode fra et diagram: valg af sprog og indstillinger, forhåndsvisning, og zip eller mappe. */
export function CodeExportDialog({ service, diagramType, doc, platform, onClose }: Props) {
  const titleId = useId();
  const generators = service.generatorsFor(diagramType);
  const [generatorId, setGeneratorId] = useState(generators[0]?.id ?? '');
  const generator = generators.find((g) => g.id === generatorId) ?? generators[0];
  const [settingsById, setSettings] = useState<Record<string, Settings>>({});
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const settings = useMemo(
    () => (generator ? { ...defaultsOf(generator.options), ...settingsById[generator.id] } : {}),
    [generator, settingsById],
  );
  const result = useMemo(() => {
    if (!generator) return null;
    try {
      return { ...generator.generate(doc, settings), error: null as string | null };
    } catch (e) {
      return { files: [], warnings: [], error: errorText(e) };
    }
  }, [generator, doc, settings]);
  const file = result?.files.find((f) => f.path === selectedFile) ?? result?.files[0] ?? null;
  const base = doc.metadata.title.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'diagram';

  const saveZip = async () => {
    if (!result) return;
    setError(null);
    try {
      const saved = await platform.exportFile({
        data: createZip(result.files),
        suggestedName: `${base}-${generator?.id ?? 'kode'}.zip`,
        mimeType: 'application/zip',
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      });
      if (saved) onClose();
    } catch (e) {
      setError(t('code.exportFailed', { message: errorText(e) }));
    }
  };

  const saveFolder = async () => {
    if (!result || !platform.saveFilesToDirectory) return;
    setError(null);
    try {
      if (await platform.saveFilesToDirectory(result.files)) onClose();
    } catch (e) {
      setError(t('code.exportFailed', { message: errorText(e) }));
    }
  };

  return (
    <div className="dmx-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="dmx-dialog dmx-code-export"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>{t('code.exportTitle')}</h2>
        {generators.length === 0 ? (
          <p className="dmx-dialog-text">{t('code.noGenerator')}</p>
        ) : (
          <>
            <label>
              {t('code.language')}
              <select
                value={generator?.id ?? ''}
                onChange={(e) => {
                  setGeneratorId(e.target.value);
                  setSelectedFile(null);
                }}
              >
                {generators.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            {generator?.options.map((o) => (
              <OptionField
                key={o.id}
                option={o}
                value={settings[o.id] ?? o.default}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, [generator.id]: { ...settings, [o.id]: v } }))
                }
              />
            ))}
            {result?.error && (
              <p role="alert" className="dmx-dialog-text">
                {result.error}
              </p>
            )}
            {result && (
              <CodeExportPreview
                files={result.files}
                warnings={result.warnings}
                selected={file?.path ?? null}
                onSelect={setSelectedFile}
              />
            )}
            {error && (
              <p role="alert" className="dmx-dialog-text">
                {error}
              </p>
            )}
          </>
        )}
        <div className="dmx-dialog-actions">
          <span className="dmx-spacer" />
          <button type="button" className="dmx-button" onClick={onClose}>
            {t('import.cancel')}
          </button>
          {generators.length > 0 && (
            <button
              type="button"
              className="dmx-button"
              disabled={!result?.files.length}
              onClick={() => void saveZip()}
            >
              {t('code.downloadZip')}
            </button>
          )}
          {generators.length > 0 && platform.saveFilesToDirectory && (
            <button
              type="button"
              className="dmx-button dmx-primary"
              disabled={!result?.files.length}
              onClick={() => void saveFolder()}
            >
              {t('code.saveToFolder')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
