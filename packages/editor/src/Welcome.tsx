// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId } from 'react';
import type { TextImport } from '@schemawerk/core';
import { COPYRIGHT } from './AboutDialog';
import { Icon } from './icons';
import { Menu } from './Menu';
import type { EditorDiagramType } from './types';

export interface WelcomeProps {
  readonly types: readonly EditorDiagramType[];
  readonly importers: readonly TextImport[];
  /** Genvejen til "Åbn" som den skal vises (fx "Ctrl+O"); udelades når editoren ikke håndterer den. */
  readonly openShortcut?: string;
  onNew(typeId: string): void;
  onOpen(): void;
  onImport(importerId: string): void;
  onAbout?(): void;
}

/** Startskærm: vælg en diagramtype, åbn en fil eller importér fra tekst. */
export function Welcome({
  types,
  importers,
  openShortcut,
  onNew,
  onOpen,
  onImport,
  onAbout,
}: WelcomeProps) {
  const headingId = useId();
  return (
    <div className="dmx-welcome" role="region" aria-labelledby={headingId}>
      <div className="dmx-welcome-inner">
        <div className="dmx-welcome-brand">
          <svg viewBox="0 0 24 24" width="40" height="40" className="dmx-logo" aria-hidden="true">
            <rect x="1" y="1" width="22" height="22" rx="6.5" />
            <circle cx="9" cy="12" r="2.6" />
            <path d="M11.4 10.9 C13.6 9 14.6 7.8 17.4 7.8 M11.4 13.1 C13.6 15 14.6 16.2 17.4 16.2" />
          </svg>
          <div>
            <h1 id={headingId}>Velkommen til Schemawerk</h1>
            <p>Vælg hvilken slags diagram du vil tegne, eller fortsæt med et eksisterende.</p>
          </div>
        </div>

        <h2 className="dmx-welcome-section">Nyt diagram</h2>
        <div className="dmx-welcome-grid">
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              className="dmx-welcome-card"
              aria-label={t.displayName}
              title={t.description}
              onClick={() => onNew(t.id)}
            >
              <span className="dmx-welcome-icon" aria-hidden="true">
                <Icon name={t.icon} size={22} />
              </span>
              <span className="dmx-welcome-card-text" aria-hidden="true">
                <span className="dmx-welcome-card-title">{t.displayName}</span>
                {t.description && (
                  <span className="dmx-welcome-card-description">{t.description}</span>
                )}
              </span>
            </button>
          ))}
        </div>

        <h2 className="dmx-welcome-section">Eksisterende</h2>
        <div className="dmx-welcome-actions">
          <button type="button" className="dmx-button dmx-welcome-action" onClick={onOpen}>
            <Icon name="folder-open" />
            Åbn fil…
            {openShortcut && <kbd className="dmx-menu-hint">{openShortcut}</kbd>}
          </button>
          {importers.length > 0 && (
            <Menu
              label="Importér"
              icon="upload"
              title="Opret et diagram fra tekst (Markdown, PlantUML eller Mermaid)"
              items={importers.map((imp) => ({
                id: imp.id,
                label: imp.label,
                icon: 'list-tree',
                hint: `.${imp.extensions[0] ?? 'txt'}`,
                onSelect: () => onImport(imp.id),
              }))}
            />
          )}
        </div>
        <footer className="dmx-welcome-footer">
          <span>{COPYRIGHT}</span>
          {onAbout && (
            <button type="button" className="dmx-link-button" onClick={onAbout}>
              Om Schemawerk
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
