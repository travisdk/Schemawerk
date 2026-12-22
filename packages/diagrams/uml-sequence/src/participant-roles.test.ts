// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { PARTICIPANT_NODE, SEQ_ACTOR_NODE } from './constants';
import { layoutSequenceDiagram, participantData } from './layout';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
import { participantRole } from './structure';

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}

const DIAGRAM = [
  '@startuml',
  'actor Bruger',
  'database "Kunde DB" as DB',
  'entity Ordre',
  'queue Kø',
  'collections Samling',
  'boundary Skærm',
  'control Styring',
  'Bruger -> DB : hent',
  '@enduml',
].join('\n');

describe('deltagerroller fra PlantUML', () => {
  it('bevarer rollen i modellen og tegner en database med en anden form end en almindelig deltager', () => {
    const doc = fromPlantUmlSequence(DIAGRAM);
    const db = doc.nodes.find((n) => n.text === 'Kunde DB');
    expect(db?.type).toBe(PARTICIPANT_NODE);
    expect(participantRole(must(db))).toBe('database');
    const layout = layoutSequenceDiagram(doc);
    expect(participantData(must(layout.nodes.get(must(db).id))).kind).toBe('database');
  });

  it('en aktør forbliver aktør, og de andre roller bevares med deres navn', () => {
    const doc = fromPlantUmlSequence(DIAGRAM);
    const role = (text: string) => doc.nodes.find((n) => n.text === text);
    expect(role('Bruger')?.type).toBe(SEQ_ACTOR_NODE);
    expect(participantRole(must(role('Ordre')))).toBe('entity');
    expect(participantRole(must(role('Kø')))).toBe('queue');
    expect(participantRole(must(role('Samling')))).toBe('collections');
    expect(participantRole(must(role('Skærm')))).toBe('boundary');
    expect(participantRole(must(role('Styring')))).toBe('control');
  });

  it('skrives tilbage til PlantUML med samme nøgleord', () => {
    const out = toPlantUmlSequence(fromPlantUmlSequence(DIAGRAM));
    expect(out).toContain('actor "Bruger" as P1');
    expect(out).toContain('database "Kunde DB" as P2');
    expect(out).toContain('entity "Ordre" as P3');
    expect(out).toContain('queue "Kø" as P4');
    expect(out).toContain('collections "Samling" as P5');
    expect(out).toContain('boundary "Skærm" as P6');
    expect(out).toContain('control "Styring" as P7');
  });

  it('frem og tilbage bevarer rollerne', () => {
    const once = fromPlantUmlSequence(DIAGRAM);
    const again = fromPlantUmlSequence(toPlantUmlSequence(once));
    expect(again.nodes.map((n) => [n.text, participantRole(n)])).toEqual(
      once.nodes.map((n) => [n.text, participantRole(n)]),
    );
  });

  it('en almindelig deltager uden rolle får ingen rolle', () => {
    const doc = fromPlantUmlSequence('@startuml\nparticipant "Shop" as S\n@enduml');
    expect(participantRole(must(doc.nodes[0]))).toBeNull();
    expect(toPlantUmlSequence(doc)).toContain('participant "Shop" as P1');
  });
});
