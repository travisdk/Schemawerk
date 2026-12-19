// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { g } from './gen-messages';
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
  if (ASSOCIATION.has(edge.type)) {
    if (isClassNode(source) && isClassNode(target) && idReference(edge, source, target, ctx))
      return;
    return associationEdge(edge, source, target, ctx);
  }
  ctx.warnings.push(
    g('view.edgeType', { type: edge.type, source: source.text, target: target.text }),
  );
}

const BY_ID = /^«(by )?id»\s*/;

/** Har klassen en egenskab med dette navn? */
function declares(node: DiagramNode, name: string): boolean {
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
    ctx.warnings.push(g('view.inheritance', { source: source.text, target: target.text }));
    return;
  }
  const targetKind = kindOf(target);
  if (edge.type === 'uml.realization' && targetKind !== 'interface')
    ctx.warnings.push(g('view.realization', { source: source.text, target: target.text }));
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
    ctx.warnings.push(g('view.association', { source: source.text, target: target.text }));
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
    ctx.warnings.push(g('view.sourceLabel', { source: source.text, target: target.text }));
  ctx.members.set(source.id, [
    ...owned,
    associationMember(target, label('label') ?? lowerFirst(target.text), multiplicity, tag),
  ]);
}

/** En reference ved id: «by id» giver id-egenskaben, og et navn der allerede er et felt i klassen tilføjes ikke igen. */
function idReference(
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
  ctx: Ctx,
): boolean {
  const named = typeof edge.data.label === 'string' ? edge.data.label : '';
  if (BY_ID.test(named)) {
    idProperty(edge, source, target, ctx);
    return true;
  }
  return named !== '' && declares(source, named);
}

/** «by id»: klassen holder kun målets id (ikke en navigation); står feltet allerede der, sker intet. */
function idProperty(edge: DiagramEdge, source: DiagramNode, target: DiagramNode, ctx: Ctx): void {
  const written = (typeof edge.data.label === 'string' ? edge.data.label : '').replace(BY_ID, '');
  const name = written.trim() || `${nameAndParams(target.text).name}Id`;
  if (declares(source, name)) return;
  const targetId = (Array.isArray(target.data.attributes) ? target.data.attributes : [])
    .map((a) => (typeof a === 'string' ? parseMember(a) : null))
    .find((m) => m?.name === 'Id');
  const multiplicity = multiplicityOf(
    typeof edge.data.targetLabel === 'string' ? edge.data.targetLabel : undefined,
  );
  const field = associationMember(target, name, multiplicity ?? '1', null);
  ctx.members.set(source.id, [
    ...(ctx.members.get(source.id) ?? []),
    { ...field, type: targetId?.type ?? 'int' },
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
