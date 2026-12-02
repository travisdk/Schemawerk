// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo } from 'react';
import { Dropdown, MenuEntry } from './Menu';
import { useEditor, useEditorStore } from './context';
import { t } from './messages';
import { colorValue } from './toolbar-items';

/** Relationstype, linjeføring og farve for den aktuelle diagramtype. */
export function ToolbarTypeMenus({ refocus }: { refocus: () => void }) {
  const store = useEditorStore();
  const type = useEditor((s) => s.type);
  const doc = useEditor((s) => s.doc);
  const layout = useEditor((s) => s.layout);
  const selection = useEditor((s) => s.selection);
  const connectionKind = useEditor((s) => s.connectionKind);
  const ctx = { doc, layout, selection };
  const selectedKind = type.selectedConnectionKind?.(ctx) ?? null;
  const shownKind = selectedKind ?? connectionKind;
  const kindLabel = type.connectionKinds?.find((k) => k.id === shownKind)?.label ?? '';
  // Diagrammets standard-linjeføring (uafhængigt af hvad der er valgt).
  const documentLine = type.currentLineStyle?.({ ...ctx, selection: null }) ?? null;
  const lineLabel = type.lineStyles?.find((l) => l.id === documentLine)?.label ?? '';
  const currentColor = type.currentColor?.(ctx) ?? null;
  // Spørg typen direkte; uden canSetColor prøves farverne, men kun når markering eller dokument ændres.
  const colorEnabled = useMemo(() => {
    if (!type.setColor) return false;
    const probe = { doc, layout, selection };
    if (type.canSetColor) return type.canSetColor(probe);
    return Boolean(type.colorChoices?.some((c) => type.setColor?.(probe, c.id) != null));
  }, [type, doc, layout, selection]);

  return (
    <>
      {type.connectionKinds && type.connectionKinds.length > 0 && (
        <div className="dmx-group">
          <Dropdown
            label={
              <span className="dmx-kind-label">
                <span className="dmx-kind-caption">{t('toolbar.relation')}</span>
                {kindLabel}
              </span>
            }
            ariaLabel={t('toolbar.relationAria', { kind: kindLabel })}
            icon="spline"
            title={
              selectedKind ? t('toolbar.relationSelectedTitle') : t('toolbar.relationNewTitle')
            }
            popup="menu"
            panelRole="menu"
          >
            {(close) =>
              type.connectionKinds?.map((kind) => (
                <MenuEntry
                  key={kind.id}
                  radio
                  item={{
                    id: kind.id,
                    label: kind.label,
                    ...(kind.hint ? { hint: kind.hint } : {}),
                    checked: kind.id === shownKind,
                    onSelect: () => undefined,
                  }}
                  onClick={() => {
                    close();
                    const state = store.getState();
                    state.setConnectionKind(kind.id);
                    state.dispatch(
                      state.type.setConnectionKind?.(state.context(), kind.id) ?? null,
                    );
                    refocus();
                  }}
                />
              ))
            }
          </Dropdown>
        </div>
      )}
      {type.lineStyles && type.setLineStyle && (
        <div className="dmx-group">
          <Dropdown
            label={
              <span className="dmx-kind-label">
                <span className="dmx-kind-caption">{t('toolbar.lines')}</span>
                {lineLabel}
              </span>
            }
            ariaLabel={t('toolbar.linesAria', { style: lineLabel })}
            icon="route"
            title={t('toolbar.linesTitle')}
            popup="menu"
            panelRole="menu"
          >
            {(close) =>
              type.lineStyles?.map((option) => (
                <MenuEntry
                  key={option.id}
                  radio
                  item={{
                    id: option.id,
                    label: option.label,
                    checked: option.id === documentLine,
                    onSelect: () => undefined,
                  }}
                  onClick={() => {
                    close();
                    const state = store.getState();
                    state.dispatch(
                      state.type.setLineStyle?.(
                        { ...state.context(), selection: null },
                        option.id,
                      ) ?? null,
                    );
                    refocus();
                  }}
                />
              ))
            }
          </Dropdown>
        </div>
      )}
      {type.colorChoices && type.setColor && (
        <div className="dmx-group">
          <Dropdown
            label={
              <>
                <span
                  className="dmx-color-dot"
                  aria-hidden="true"
                  style={{ color: colorValue(type.colorChoices, currentColor) }}
                />
                {t('toolbar.color')}
              </>
            }
            title={t('toolbar.colorTitle')}
            disabled={!colorEnabled}
            popup="true"
            panelRole="group"
            panelLabel={t('toolbar.colorPanel')}
            panelClassName="dmx-swatch-panel"
          >
            {(close) => (
              <>
                <div className="dmx-swatches">
                  {type.colorChoices?.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="dmx-swatch"
                      aria-label={t('toolbar.colorAria', { color: c.label })}
                      title={c.label}
                      aria-pressed={currentColor === c.id}
                      style={{ color: `light-dark(${c.light}, ${c.dark})` }}
                      onClick={() => {
                        const state = store.getState();
                        state.dispatch(type.setColor?.(state.context(), c.id) ?? null);
                        close();
                        refocus();
                      }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="dmx-menu-item"
                  title={t('toolbar.autoColorTitle')}
                  onClick={() => {
                    const state = store.getState();
                    state.dispatch(type.setColor?.(state.context(), null) ?? null);
                    close();
                    refocus();
                  }}
                >
                  {t('toolbar.autoColor')}
                </button>
              </>
            )}
          </Dropdown>
        </div>
      )}
    </>
  );
}
