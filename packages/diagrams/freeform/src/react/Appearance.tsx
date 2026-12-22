// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  type Command,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EditorEffect,
} from '@schemawerk/core';
import { useEditor } from '@schemawerk/editor';
import {
  appearanceOf,
  clearAppearanceKey,
  recentColors,
  setAppearance,
  type Appearance,
} from '../appearance';
import { setLineData } from '../commands';
import { ALIGNS, DASHES, END_KINDS, LINE_KINDS, VALIGNS } from '../constants';
import { t, type MessageKey } from '../messages';
import { endOf, isIcon, isShape, lineKindOf } from '../model';
import { ColorField } from './ColorField';
import { NumberRow, SelectRow, Toggle } from './controls';

type Item = DiagramNode | DiagramEdge;
type Dispatch = (effect: EditorEffect | null) => unknown;

const effectOf = (command: Command | null): EditorEffect | null => (command ? { command } : null);
const isEdge = (item: Item): item is DiagramEdge => 'source' in item;
const ALIGN_GLYPH = { left: '⇤', center: '↔', right: '⇥' } as const;
const VALIGN_GLYPH = { top: '⤒', middle: '↕', bottom: '⤓' } as const;

interface Props {
  readonly a: Appearance;
  readonly set: (patch: Appearance) => void;
  readonly frame: boolean;
}

interface LineProps {
  readonly doc: DiagramDocument;
  readonly lines: DiagramEdge[];
  readonly dispatch: Dispatch;
}

interface ColorsProps {
  readonly a: Appearance;
  readonly frame: boolean;
  readonly doc: DiagramDocument;
  readonly pick: (key: 'fill' | 'stroke') => (color: string | undefined) => void;
}

/** Tekstens placering i figuren. */
function AlignButtons({ a, set }: Pick<Props, 'a' | 'set'>) {
  return (
    <>
      {ALIGNS.map((x) => (
        <Toggle
          key={x}
          pressed={(a.align ?? 'center') === x}
          label={t(`align.${x}` as MessageKey)}
          glyph={ALIGN_GLYPH[x]}
          onClick={() => set({ align: x })}
        />
      ))}
      {VALIGNS.map((x) => (
        <Toggle
          key={x}
          pressed={(a.valign ?? 'middle') === x}
          label={t(`valign.${x}` as MessageKey)}
          glyph={VALIGN_GLYPH[x]}
          onClick={() => set({ valign: x })}
        />
      ))}
    </>
  );
}

/** Skriften: størrelse, fed, kursiv og (for figurer) justering af teksten. */
function TextControls({ a, set, frame }: Props) {
  return (
    <>
      <NumberRow
        label={t('panel.fontSize')}
        min={8}
        max={96}
        value={typeof a.fontSize === 'number' ? a.fontSize : 14}
        onPick={(fontSize) => set({ fontSize })}
      />
      <div className="ff-buttons" role="group" aria-label={t('panel.text')}>
        <Toggle
          pressed={a.bold === true}
          label={t('panel.bold')}
          glyph="B"
          onClick={() => set({ bold: a.bold !== true })}
        />
        <Toggle
          pressed={a.italic === true}
          label={t('panel.italic')}
          glyph="I"
          onClick={() => set({ italic: a.italic !== true })}
        />
        {frame && <AlignButtons a={a} set={set} />}
      </div>
    </>
  );
}

/** Linjens form og enderne (pilespidser); gælder alle markerede linjer. */
function LineControls({ doc, lines, dispatch }: LineProps) {
  const first = lines[0] as DiagramEdge;
  const setLines = (key: string) => (value: string) => {
    const commands = lines.flatMap((l) => setLineData(doc, l.id, key, value) ?? []);
    dispatch(effectOf(composite(t('command.setLine'), commands)));
  };
  return (
    <>
      <h3>{t('panel.line')}</h3>
      <SelectRow
        label={t('panel.kind')}
        value={lineKindOf(first)}
        options={LINE_KINDS}
        name="line"
        onPick={setLines('kind')}
      />
      <SelectRow
        label={t('panel.startEnd')}
        value={endOf(first, 'source')}
        options={END_KINDS}
        name="end"
        onPick={setLines('sourceEnd')}
      />
      <SelectRow
        label={t('panel.endEnd')}
        value={endOf(first, 'target')}
        options={END_KINDS}
        name="end"
        onPick={setLines('targetEnd')}
      />
    </>
  );
}

/** De markerede elementer og handlingerne, der ændrer udseendet på dem alle. */
function useStyled() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const multi = useEditor((s) => s.multi);
  const dispatch = useEditor((s) => s.dispatch);
  const ids = multi.length > 0 ? multi : selection ? [selection] : [];
  const items: Item[] = ids.flatMap(
    (id) => doc.nodes.find((n) => n.id === id) ?? doc.edges.find((e) => e.id === id) ?? [],
  );
  const set = (patch: Appearance) => dispatch(effectOf(setAppearance(doc, ids, patch)));
  const pick = (key: 'fill' | 'stroke') => (c: string | undefined) =>
    c ? set({ [key]: c }) : dispatch(effectOf(clearAppearanceKey(doc, ids, key)));
  return { doc, dispatch, items, set, pick };
}

/** Fyld og linjefarve; fyld kun for figurer. */
function Colors({ a, frame, doc, pick }: ColorsProps) {
  const dark = document.documentElement.dataset.theme === 'dark';
  const recent = recentColors(doc);
  const field = (key: 'fill' | 'stroke', label: string) => (
    <ColorField
      label={label}
      value={a[key] as string | undefined}
      recent={recent}
      dark={dark}
      onPick={pick(key)}
    />
  );
  return (
    <>
      {frame && field('fill', t('panel.fill'))}
      {field('stroke', t('panel.stroke'))}
    </>
  );
}

/** Udseendet og linjens egenskaber for de markerede elementer; ændringer gælder dem alle på én gang. */
export function AppearanceForm() {
  const { doc, dispatch, items, set, pick } = useStyled();
  const first = items[0];
  if (!first) return <p className="ff-hint">{t('panel.nothingSelected')}</p>;
  const a = appearanceOf(first);
  const lines = items.filter(isEdge);
  const frame = items.some((i) => !isEdge(i) && isShape(i));
  const textual = frame || lines.length > 0;
  return (
    <div className="ff-form" data-testid="appearance-form">
      <h3>{t('panel.appearance')}</h3>
      <Colors a={a} frame={frame} doc={doc} pick={pick} />
      <NumberRow
        label={t('panel.width')}
        min={0.5}
        max={12}
        step={0.5}
        value={typeof a.strokeWidth === 'number' ? a.strokeWidth : 1.4}
        onPick={(strokeWidth) => set({ strokeWidth })}
      />
      {textual && (
        <SelectRow
          label={t('panel.dash')}
          value={(a.dash as string) ?? 'solid'}
          options={DASHES}
          name="dash"
          onPick={(dash) => set({ dash })}
        />
      )}
      {textual && <TextControls a={a} set={set} frame={frame} />}
      <NumberRow
        label={t('panel.opacity')}
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={typeof a.opacity === 'number' ? a.opacity : 1}
        onPick={(opacity) => set({ opacity })}
      />
      {lines.length > 0 && <LineControls doc={doc} lines={lines} dispatch={dispatch} />}
      {items.some((i) => !isEdge(i) && isIcon(i)) && (
        <p className="ff-hint">{t('panel.iconHint')}</p>
      )}
    </div>
  );
}
