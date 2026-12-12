// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramEdge, DiagramNode } from '@schemawerk/core';
import { parseMember, type ParsedMember } from './member-lines';
import type { Multiplicity, ViewMember } from './view';
import { isClassNode, kindOf, multiplicityOf, nameAndParams } from './view-kinds';

/** Forbindelser i et klassediagram: arv, implementering og associationer (som egenskaber på klassen). */

export interface Ctx {
  readonly members: Map<string, ViewMember[]>;
  readonly bases: Map<string, { extends: string[]; implements: string[] }>;
  readonly byId: Map<string, DiagramNode>;
  readonly warnings: string[];
}

const GENERALIZATION = new Set(['uml.generalization', 'uml.realization']);
const ASSOCIATION = new Set([
  'uml.association',
  'uml.directed-association',
  'uml.composition',
  'uml.aggregation',
]);

/** Kanten bliver til arv/implementering, en association, eller en advarsel når den ikke kan udtrykkes. */
export function addEdge(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
  ctx: Ctx,
): void {
  if (GENERALIZATION.has(edge.type)) return inheritanceEdge(edge, source, target, ctx);
  if (ASSOCIATION.has(edge.type)) return associationEdge(edge, source, target, ctx);
  // Referencen står allerede som egenskab med id-typen i klassen.
  if (edge.type === 'uml.id-reference' && declares(source, edge.data.label)) return;
  ctx.warnings.push(
    `Forbindelsen ${edge.type} (${source.text} → ${target.text}) kan ikke udtrykkes i kode og bevares ikke.`,
  );
}

/** Har klassen en egenskab med navnet fra etiketten `«id» navn`? */
function declares(node: DiagramNode, label: unknown): boolean {
  const name = typeof label === 'string' ? label.replace(/^«id»\s*/, '') : '';
  const attributes = Array.isArray(node.data.attributes) ? node.data.attributes : [];
  return attributes.some(
    (a) => typeof a === 'string' && parseMember(a)?.name.toLowerCase() === name.toLowerCase(),
  );
}

function inheritanceEdge(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
  ctx: Ctx,
): void {
  if (!isClassNode(source) || !isClassNode(target)) {
    ctx.warnings.push(
      `${source.text} → ${target.text}: arv kun mellem klasser og interfaces bevares.`,
    );
    return;
  }
  const targetKind = kindOf(target);
  if (edge.type === 'uml.realization' && targetKind !== 'interface')
    ctx.warnings.push(
      `${source.text} realiserer ${target.text}, som ikke er et interface; det bliver til arv.`,
    );
  const implement =
    edge.type === 'uml.realization' ||
    (targetKind === 'interface' && kindOf(source) !== 'interface');
  const from = ctx.bases.get(source.id);
  if (implement) from?.implements.push(target.id);
  else from?.extends.push(target.id);
}

function associationEdge(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
  ctx: Ctx,
): void {
  if (!isClassNode(source) || !isClassNode(target)) {
    ctx.warnings.push(
      `Forbindelsen ${source.text} → ${target.text} kan kun bevares mellem klasser.`,
    );
    return;
  }
  const label = (key: string) =>
    typeof edge.data[key] === 'string' ? (edge.data[key] as string) : undefined;
  const tag =
    edge.type === 'uml.composition'
      ? 'composition'
      : edge.type === 'uml.aggregation'
        ? 'aggregation'
        : null;
  const multiplicity = multiplicityOf(label('targetLabel')) ?? '1';
  const owned = ctx.members.get(source.id) ?? [];
  if (edge.type === 'uml.association') {
    // En ikke-rettet forbindelse: egenskab på begge sider.
    const back = multiplicityOf(label('sourceLabel')) ?? '1';
    ctx.members.set(target.id, [
      ...(ctx.members.get(target.id) ?? []),
      associationMember(source, label('label') ?? lowerFirst(source.text), back, null),
    ]);
    ctx.members.set(source.id, [
      ...owned,
      associationMember(target, label('label') ?? lowerFirst(target.text), multiplicity, null),
    ]);
    return;
  }
  if (label('sourceLabel'))
    ctx.warnings.push(
      `${source.text} → ${target.text}: sourceLabel (multiplicitet i kildeenden) kan ikke udtrykkes og bevares ikke.`,
    );
  ctx.members.set(source.id, [
    ...owned,
    associationMember(target, label('label') ?? lowerFirst(target.text), multiplicity, tag),
  ]);
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** En egenskab der peger på en anden klasse: navnet er forbindelsens etiket, typen er målet. */
function associationMember(
  target: DiagramNode,
  name: string,
  multiplicity: Multiplicity,
  tag: string | null,
): ViewMember {
  const base = nameAndParams(target.text).name;
  const parsed = parseMember(`${name}: ${base}`);
  const fallback: ParsedMember = {
    isOperation: false,
    name,
    type: base,
    visibility: 'public',
    isStatic: false,
    isAbstract: false,
    params: [],
  };
  return { ...(parsed ?? fallback), tag, multiplicity };
}
