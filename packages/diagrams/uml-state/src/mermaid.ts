// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setMetadata, type DiagramDocument } from '@schemawerk/core';
import { mermaidHeader, readMermaid } from '@schemawerk/diagram-common';
import { fromPlantUmlState, stateLines } from './plantuml';

/**
 * Eksporterer som Mermaid (`stateDiagram-v2`). Tilstande får korte id'er med
 * navnet som beskrivelse, aktiviteter skrives som `S1 : aktivitet`, start-
 * og slutpunkter som [*], og sammensatte tilstande som `state S1 { … }`.
 */
export function toMermaidState(doc: DiagramDocument): string {
  const out = mermaidHeader('stateDiagram-v2', doc.metadata.title);
  for (const line of stateLines(doc, { indent: '  ', separateBlock: true })) out.push(`  ${line}`);
  return `${out.join('\n')}\n`;
}

/**
 * Læser Mermaids `stateDiagram`/`stateDiagram-v2`. Syntaksen for tilstande,
 * [*], <<choice>>, beskrivelser og transitioner er den samme som i PlantUML,
 * så linjerne læses af samme parser; noter og retning ignoreres.
 */
export function fromMermaidState(text: string): DiagramDocument {
  const { title, lines } = readMermaid(text, /^stateDiagram(-v2)?\b/);
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^note\s/.test(line) && !line.includes(':')) {
      while (i < lines.length && lines[i] !== 'end note') i++;
      continue;
    }
    if (/^(direction|classDef|class|style|note)\b/.test(line) || line === '--') continue;
    kept.push(line);
  }
  const doc = fromPlantUmlState(kept.join('\n'));
  return title ? setMetadata({ title }).apply(doc).doc : doc;
}
