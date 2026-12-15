// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';

/** Linjerne i eksporten, trimmet; `from` er den første linje der starter med teksten. */
const lines = (text: string) =>
  toPlantUmlSequence(fromPlantUmlSequence(text))
    .split('\n')
    .map((l) => l.trim());

const DIAGRAM = [
  '@startuml',
  'participant "A" as A',
  'participant "B" as B',
  'A -> B : go',
  'alt ok',
  '  B --> A : svar',
  'else fejl',
  '  B --> A : fejl',
  'end',
  'B --> A : slut',
  '@enduml',
].join('\n');

/** Linjerne i en gren: fra `start` til den næste `end` eller `else`. */
function branch(out: string[], start: string): string[] {
  const from = out.indexOf(start);
  const stop = out.findIndex((l, i) => i > from && (l === 'end' || l.startsWith('else')));
  return out.slice(from, stop);
}

describe('aktiveringer og rammer', () => {
  it('hver gren starter med de aktiveringer, der gjaldt før rammen', () => {
    const out = lines(DIAGRAM);
    // B blev aktiveret af «go» før rammen; else-grenen skal også have bjælken, så «fejl» lukker den.
    expect(branch(out, 'else fejl')).toContain('deactivate P2');
  });

  it('fortsættes efter rammen fra tilstanden efter den første gren', () => {
    const out = lines(DIAGRAM);
    // Første gren lukkede B's bjælke med «svar», så efter rammen er der ingen bjælke at lukke.
    const after = out.slice(out.indexOf('end') + 1);
    expect(after).not.toContain('deactivate P2');
  });

  it('en bjælke, der åbnes i en gren og ikke lukkes der, lukkes ikke af andre grene', () => {
    const out = lines(
      [
        '@startuml',
        'participant "A" as A',
        'participant "B" as B',
        'alt ok',
        '  A -> B : start',
        'else fejl',
        '  B --> A : fejl',
        'end',
        '@enduml',
      ].join('\n'),
    );
    // «start» åbner B's bjælke i første gren, men else-grenen ser den ikke: «fejl» har ingen at lukke.
    expect(branch(out, 'else fejl')).not.toContain('deactivate P2');
  });
});
