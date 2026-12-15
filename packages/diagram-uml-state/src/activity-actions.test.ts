// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { applyEffect, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { layoutStateDiagram } from './layout';
import { fromPlantUmlState } from './plantuml';
import { createUmlStateType } from './type';

const type = createUmlStateType({});
const ctx = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutStateDiagram(doc),
  selection,
});
const action = (id: string) => {
  const found = type.actions?.find((a) => a.id === id);
  if (!found) throw new Error(`mangler ${id}`);
  return found;
};

function doc(): DiagramDocument {
  return fromPlantUmlState('@startuml\nstate Ny : do / vent\nstate Anden\n@enduml');
}
const idOf = (d: DiagramDocument, name: string) => d.nodes.find((n) => n.text === name)?.id ?? '';

describe('aktivitetsknappen', () => {
  it('ligger i gruppen «Aktivitet» med entry, do og exit', () => {
    const groups = (type.actions ?? []).filter((a) => a.group !== undefined);
    expect(groups.map((a) => a.id)).toEqual(['activity-entry', 'activity-do', 'activity-exit']);
    expect(new Set(groups.map((a) => a.group)).size).toBe(1);
    expect(groups.map((a) => a.label)).toEqual(['entry', 'do', 'exit']);
  });

  it('er kun aktiv, når en tilstand er valgt', () => {
    const d = doc();
    for (const id of ['activity-entry', 'activity-do', 'activity-exit']) {
      expect(action(id).isEnabled(ctx(d, null))).toBe(false);
      expect(action(id).isEnabled(ctx(d, idOf(d, 'Ny')))).toBe(true);
    }
  });

  it('indsætter linjen efter de eksisterende aktiviteter og åbner redigeringen med markøren på linjen', () => {
    const d = doc();
    const id = idOf(d, 'Ny');
    const effect = action('activity-entry').run(ctx(d, id));
    expect(effect?.edit).toEqual({ nodeId: id, focus: 'list:activities:1:end' });
    const next = applyEffect(ctx(d, id), effect).doc;
    const node = next.nodes.find((n) => n.id === id);
    expect(node?.data.activities).toEqual(['do / vent', 'entry /']);
  });

  it('hver knap skriver sin egen aktivitet, og en tom tilstand får den som første', () => {
    const d = doc();
    const id = idOf(d, 'Anden');
    const next = applyEffect(ctx(d, id), action('activity-exit').run(ctx(d, id))).doc;
    expect(next.nodes.find((n) => n.id === id)?.data.activities).toEqual(['exit /']);
    const again = applyEffect(ctx(next, id), action('activity-do').run(ctx(next, id))).doc;
    expect(again.nodes.find((n) => n.id === id)?.data.activities).toEqual(['exit /', 'do /']);
  });

  it('er ikke aktiv for en start- eller sluttilstand', () => {
    const d = fromPlantUmlState('@startuml\n[*] --> Ny\n@enduml');
    const start = d.nodes.find((n) => n.type === 'uml.initial');
    expect(action('activity-entry').isEnabled(ctx(d, start?.id ?? null))).toBe(false);
  });
});
