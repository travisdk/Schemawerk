// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { BrandIcon, BrandName } from './Brand';
import { useId } from 'react';
import { displayVersion, type DiagramExample, type TextImport } from '@schemawerk/core';
import { COPYRIGHT } from './AboutDialog';
import { Icon } from './icons';
import { Menu } from './Menu';
import type { EditorDiagramType } from './types';
import { WelcomeExamples } from './WelcomeExamples';
import { t } from './messages';

export interface WelcomeProps {
  readonly types: readonly EditorDiagramType[];
  readonly importers: readonly TextImport[];
  /** Indbyggede eksempler (vises grupperet efter diagramtype). */
  readonly examples?: readonly DiagramExample[];
  /** Genvejen til "Åbn" som den skal vises (fx "Ctrl+O"); udelades når editoren ikke håndterer den. */
  readonly openShortcut?: string;
  onNew(typeId: string): void;
  onOpen(): void;
  onImport(importerId: string): void;
  /** Kodeimport (C#/TypeScript); udelades når værten ikke har den. */
  onImportCode?: (() => void) | undefined;
  onOpenExample?(exampleId: string): void;
  onAbout?(): void;
  onPreferences?(): void;
  /** Appens version; vises med småt under logoet. */
  readonly version?: string;
}

/** Et kort pr. diagramtype, der opretter et nyt dokument af typen. */
function TypeCards({ types, onNew }: Pick<WelcomeProps, 'types' | 'onNew'>) {
  return (
    <div className="dmx-welcome-grid">
      {types.map((type) => (
        <button
          key={type.id}
          type="button"
          className="dmx-welcome-card"
          aria-label={type.displayName}
          title={type.description}
          onClick={() => onNew(type.id)}
        >
          <span className="dmx-welcome-icon" aria-hidden="true">
            <Icon name={type.icon} size={22} />
          </span>
          <span className="dmx-welcome-card-text" aria-hidden="true">
            <span className="dmx-welcome-card-title">{type.displayName}</span>
            {type.description && (
              <span className="dmx-welcome-card-description">{type.description}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Åbn en fil eller importér fra tekst. */
function ExistingActions({
  importers,
  openShortcut,
  onOpen,
  onImport,
  onImportCode,
}: Pick<WelcomeProps, 'importers' | 'openShortcut' | 'onOpen' | 'onImport' | 'onImportCode'>) {
  return (
    <div className="dmx-welcome-actions">
      <button type="button" className="dmx-button dmx-welcome-action" onClick={onOpen}>
        <Icon name="folder-open" />
        {t('welcome.open')}
        {openShortcut && <kbd className="dmx-menu-hint">{openShortcut}</kbd>}
      </button>
      {importers.length > 0 && (
        <Menu
          label={t('welcome.import')}
          icon="upload"
          title={t('welcome.importTitle')}
          items={[
            ...importers.map((imp) => ({
              id: imp.id,
              label: imp.label,
              icon: 'list-tree',
              hint: `.${imp.extensions[0] ?? 'txt'}`,
              onSelect: () => onImport(imp.id),
            })),
            ...(onImportCode
              ? [{ id: 'code', label: t('code.menu'), icon: 'code', onSelect: onImportCode }]
              : []),
          ]}
        />
      )}
    </div>
  );
}

function WelcomeFooter({
  onAbout,
  onPreferences,
}: Pick<WelcomeProps, 'onAbout' | 'onPreferences'>) {
  return (
    <footer className="dmx-welcome-footer">
      <span>{COPYRIGHT}</span>
      <span className="dmx-welcome-footer-links">
        {onPreferences && (
          <button type="button" className="dmx-link-button" onClick={onPreferences}>
            {t('welcome.settings')}
          </button>
        )}
        {onAbout && (
          <button type="button" className="dmx-link-button" onClick={onAbout}>
            {t('welcome.about')}
          </button>
        )}
      </span>
    </footer>
  );
}

/** Startskærm: vælg en diagramtype, åbn en fil, importér fra tekst eller åbn et eksempel. */
export function Welcome(props: WelcomeProps) {
  const { types, examples = [], onOpenExample } = props;
  const headingId = useId();
  return (
    <div className="dmx-welcome" role="region" aria-labelledby={headingId}>
      <div className="dmx-welcome-inner">
        <div className="dmx-welcome-brand">
          <div className="dmx-welcome-mark">
            <BrandIcon size={48} />
            {props.version && (
              <span className="dmx-welcome-version">{displayVersion(props.version)}</span>
            )}
          </div>
          <div>
            <h1 id={headingId}>
              <BrandName text={t('welcome.heading')} />
            </h1>
            <p>{t('welcome.intro')}</p>
          </div>
        </div>
        <h2 className="dmx-welcome-section">{t('welcome.new')}</h2>
        <TypeCards {...props} />
        <h2 className="dmx-welcome-section">{t('welcome.existing')}</h2>
        <ExistingActions {...props} />
        {onOpenExample && (
          <WelcomeExamples types={types} examples={examples} onOpen={onOpenExample} />
        )}
        <WelcomeFooter {...props} />
      </div>
    </div>
  );
}
