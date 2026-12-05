// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEditor } from './context';
import { t } from './messages';
import { MOD } from './platform-keys';
import { usePreferences } from './preferences';
import type { EditorDiagramType } from './types';

/** Tekstene i tastaturtippet for diagramtypen (genveje, typens tips og markeringshint). */
export function hintTexts(type: EditorDiagramType): string[] {
  return (type.actions ?? [])
    .filter((a) => a.shortcut)
    .map((a) => `${a.shortcut}: ${a.label.toLowerCase()}`)
    .concat(type.hints ?? [])
    .concat(
      (type.multiSelect ?? Boolean(type.moveNode))
        ? [
            t('hint.shiftClick'),
            t('hint.marquee'),
            ...(type.copy ? [t('hint.clipboard', { mod: MOD })] : []),
            t('hint.rightClick'),
            t('hint.pan'),
          ]
        : [],
    );
}

/** Tastaturtippet nederst på lærredet (slået til/fra i indstillinger). */
export function KeyHints() {
  const preferences = usePreferences();
  const type = useEditor((s) => s.type);
  if (!preferences.showHints) return null;
  return (
    <p className="dmx-hints" aria-hidden="true">
      {[...hintTexts(type), t('hint.minimap', { key: 'Alt+M' })].map((hint) => {
        const split = hint.indexOf(': ');
        const key = split > 0 ? hint.slice(0, split) : '';
        // Kun korte tastnavne (Insert, Alt+↑, Enter/F2) vises som taster.
        return key && key.length <= 12 ? (
          <span key={hint} className="dmx-hint">
            <kbd>{hint.slice(0, split)}</kbd>
            {hint.slice(split + 2)}
          </span>
        ) : (
          <span key={hint} className="dmx-hint">
            {hint}
          </span>
        );
      })}
    </p>
  );
}
