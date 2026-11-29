// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setMetadata, type DiagramDocument } from '@diagrammix/core';
import { mermaidHeader, readMermaid } from '@diagrammix/uml-common';
import { CHOICE_NODE, FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from './constants';
import { activitiesOf } from './layout';
import { fromPlantUmlState } from './plantuml';

const quote = (text: string) => `"${text.replace(/"/g, "'")}"`;

/**
 * Eksporterer som Mermaid (`stateDiagram-v2`). Tilstande får korte id'er med
 * navnet som beskrivelse, aktiviteter skrives som `S1 : aktivitet`, og start-
 * og slutpunkter som [*].
 */
export function toMermaidState(doc: DiagramDocument): string {
  const out = mermaidHeader('stateDiagram-v2', doc.metadata.title);
  const ref = new Map<string, string>();
  let states = 0;
  let choices = 0;
  for (const n of doc.nodes) {
    if (n.type === STATE_NODE) {
      const id = `S${++states}`;
      ref.set(n.id, id);
      out.push(`  state ${quote(n.text)} as ${id}`);
      for (const a of activitiesOf(n)) out.push(`  ${id} : ${a}`);
    } else if (n.type === CHOICE_NODE) {
      const id = `C${++choices}`;
      ref.set(n.id, id);
      out.push(`  state ${id} <<choice>>`);
    } else if (n.type === INITIAL_NODE || n.type === FINAL_NODE) {
      ref.set(n.id, '[*]');
    }
  }
  for (const e of doc.edges) {
    const s = ref.get(e.source);
    const t = ref.get(e.target);
    if (!s || !t || e.type !== TRANSITION) continue;
    const label = typeof e.data.label === 'string' && e.data.label ? ` : ${e.data.label}` : '';
    out.push(`  ${s} --> ${t}${label}`);
  }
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
