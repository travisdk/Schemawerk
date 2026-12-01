// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode } from '@schemawerk/core';

/** Et klassediagram bygget fra bunden: alle konstruktioner der skal kunne gå tur gennem koden. */
export function sampleClasses(ts = false): DiagramDocument {
  // TypeScript har andre typenavne og ingen structs/records og standardværdier i signaturer.
  const t = (text: string) => (ts ? text.replace(/\bint\b|\bdouble\b/g, 'number') : text);
  const node = (id: string, text: string, raw: Record<string, unknown>): DiagramNode => {
    const data: Record<string, unknown> = { ...raw };
    if (ts) {
      if (data.stereotype === 'record' || data.stereotype === 'struct') delete data.stereotype;
      if (Array.isArray(data.attributes)) data.attributes = (data.attributes as string[]).map(t);
      if (Array.isArray(data.operations))
        data.operations = (data.operations as string[]).map((o) => t(o).replace(' = "x"', ''));
    }
    return { id, type: 'uml.class', text, data: { x: 0, y: 0, ...data } as DiagramNode['data'] };
  };
  const edge = (
    id: string,
    type: string,
    source: string,
    target: string,
    data: Record<string, string> = {},
  ): DiagramEdge => ({ id, type, source, target, data });
  const nodes: DiagramNode[] = [
    node('a', 'Shape', {
      stereotype: 'abstract',
      attributes: ['+ Id: int', '# Name: string', '{static} + Count: int'],
      operations: [
        '{abstract} + Area(): double',
        '{abstract} + Draw(canvas: Canvas): void',
        '+ Describe(prefix: string = "x"): string',
      ],
      namespace: 'Geo',
    }),
    node('b', 'Circle', {
      attributes: ['- radius: double'],
      operations: ['+ Circle(radius: double)', '+ Area(): double', '+ Draw(canvas: Canvas): void'],
      namespace: 'Geo',
    }),
    node('c', 'Drawable', {
      stereotype: 'interface',
      operations: ['+ Draw(canvas: Canvas): void'],
      namespace: 'Geo',
    }),
    node('d', 'Canvas', {
      attributes: ['+ Width: int', '+ Height: int'],
      operations: ['+ Clear(): void'],
      namespace: 'Geo',
    }),
    node('e', 'Color', {
      stereotype: 'enumeration',
      attributes: ['Red', 'Green = 2', 'Blue'],
      namespace: 'Geo',
    }),
    node('f', 'Point', {
      stereotype: 'struct',
      attributes: ['+ X: double', '+ Y: double'],
      namespace: 'Geo',
    }),
    node('g', 'Address', {
      stereotype: 'record',
      attributes: ['+ Street: string', '+ City: string'],
      namespace: 'Geo',
    }),
    node('h', 'Scene', { attributes: ['+ Title: string'], namespace: 'Geo' }),
  ];
  const edges: DiagramEdge[] = [
    edge('e1', 'uml.generalization', 'b', 'a'),
    edge('e2', 'uml.realization', 'a', 'c'),
    edge('e3', 'uml.composition', 'h', 'b', { label: 'shapes', targetLabel: '0..*' }),
    edge('e4', 'uml.aggregation', 'h', 'd', { label: 'canvas', targetLabel: '1' }),
    edge('e5', 'uml.directed-association', 'b', 'f', { label: 'origin', targetLabel: '0..1' }),
    edge('e6', 'uml.directed-association', 'a', 'g', { label: 'addresses', targetLabel: '1..*' }),
  ];
  return {
    id: 'd',
    diagramType: 'uml-class',
    schemaVersion: 2,
    nodes,
    edges,
    styles: {},
    metadata: { title: 'Geo', createdAt: '', modifiedAt: '' },
  };
}
