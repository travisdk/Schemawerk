// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { csharpAttributes, csharpMembers, csharpParameters, modifierWords } from './csharp-members';
import { fluentChains } from './csharp-fluent';
import {
  emptyMember,
  type CodeMember,
  type CodeType,
  type EnumValue,
  type FluentChain,
  type TypeKind,
  type Visibility,
} from './model';
import { children, field, firstNamed, leadingComments, named, umlTags, visibilityOf } from './tree';
import type { SyntaxNode } from './wasm';

const KINDS: Record<string, TypeKind> = {
  class_declaration: 'class',
  interface_declaration: 'interface',
  record_declaration: 'record',
  record_struct_declaration: 'struct',
  struct_declaration: 'struct',
  enum_declaration: 'enum',
};

function baseTypes(node: SyntaxNode): string[] {
  const list = firstNamed(node, 'base_list');
  if (!list) return [];
  return list.namedChildren
    .filter((c): c is SyntaxNode => c !== null)
    .map((c) =>
      c.type === 'primary_constructor_base_type' ? (c.namedChildren[0]?.text ?? '') : c.text,
    )
    .filter(Boolean);
}

function enumValues(node: SyntaxNode): EnumValue[] {
  const list = firstNamed(node, 'enum_member_declaration_list');
  return list
    ? named(list, 'enum_member_declaration').map((m) => ({
        name: m.namedChildren[0]?.text ?? '',
        value: m.namedChildren[1]?.text ?? null,
      }))
    : [];
}

/** Konfigurationen i `OnModelCreating` og i `IEntityTypeConfiguration<T>.Configure`. */
function configuration(node: SyntaxNode, bases: readonly string[]): FluentChain[] {
  const body = firstNamed(node, 'declaration_list');
  if (!body) return [];
  const chains: FluentChain[] = [];
  const configured =
    bases.map((b) => /^IEntityTypeConfiguration<\s*([\w.]+)\s*>$/.exec(b)?.[1]).find(Boolean) ??
    null;
  for (const method of named(body, 'method_declaration')) {
    const name = field(method, 'name')?.text;
    const block = firstNamed(method, 'block');
    if (!block) continue;
    const param = named(field(method, 'parameters') ?? method, 'parameter')[0];
    const paramType = field(param ?? method, 'type')?.text ?? '';
    const builder = /^EntityTypeBuilder<\s*([\w.]+)\s*>$/.exec(paramType)?.[1];
    if (name === 'BuildModel' || name === 'BuildTargetModel') continue;
    if (name === 'OnModelCreating' || paramType === 'ModelBuilder')
      chains.push(...fluentChains(block, null));
    else if (name === 'Configure' && configured)
      chains.push(...fluentChains(block, configured.split('.').pop() ?? configured));
    else if (builder) chains.push(...fluentChains(block, builder.split('.').pop() ?? builder));
  }
  return chains;
}

/** `BuildModel` i en `ModelSnapshot`: kæderne med entiteter angivet som tekst (`Entity("Ns.Navn", …)`). */
function snapshotChains(node: SyntaxNode, bases: readonly string[]): FluentChain[] {
  const body = firstNamed(node, 'declaration_list');
  if (!body || !bases.some((b) => b.split('.').pop() === 'ModelSnapshot')) return [];
  const method = named(body, 'method_declaration').find(
    (m) => field(m, 'name')?.text === 'BuildModel',
  );
  const block = method ? firstNamed(method, 'block') : undefined;
  return block ? fluentChains(block, null) : [];
}

interface Context {
  /** `#nullable`-direktiverne i filen: linjen og hvad de sætter (null = `restore`). */
  readonly directives: readonly {
    readonly line: number;
    readonly mode: 'enable' | 'disable' | null;
  }[];
  readonly file: string;
  readonly namespace: string;
}

/** Direktivet der gælder ved en linje: det sidste før den. `warnings` ændrer ikke annotationerne. */
function nullableAt(ctx: Context, row: number): 'enable' | 'disable' | null {
  let mode: 'enable' | 'disable' | null = null;
  for (const d of ctx.directives) if (d.line < row) mode = d.mode;
  return mode;
}

const DIRECTIVE =
  /^\s*#\s*nullable\s+(enable|disable|restore)(?:\s+(annotations|warnings))?\s*(?:\/\/.*)?$/;

function nullableDirectives(text: string): Context['directives'] {
  const out: { line: number; mode: 'enable' | 'disable' | null }[] = [];
  text.split(/\r\n|\r|\n/).forEach((line, i) => {
    const m = DIRECTIVE.exec(line);
    if (!m || m[2] === 'warnings') return;
    out.push({ line: i, mode: m[1] === 'restore' ? null : (m[1] as 'enable' | 'disable') });
  });
  return out;
}

function declare(node: SyntaxNode, kind: TypeKind, ctx: Context): CodeType {
  const words = modifierWords(node);
  const name = field(node, 'name')?.text ?? '';
  const typeParams = named(firstNamed(node, 'type_parameter_list') ?? node, 'type_parameter').map(
    (p) => p.text,
  );
  const bases = baseTypes(node);
  const body = firstNamed(node, 'declaration_list');
  const fallback: Visibility = kind === 'interface' ? 'public' : 'private';
  const members: CodeMember[] = body
    ? csharpMembers(body, kind === 'interface' ? 'public' : fallback)
    : [];
  // En records positionelle parametre er properties.
  const primary = node.type.startsWith('record') ? firstNamed(node, 'parameter_list') : undefined;
  const positional: CodeMember[] = primary
    ? csharpParameters(primary).map((p) => ({ ...emptyMember('property', p.name), type: p.type }))
    : [];
  return {
    language: 'csharp',
    kind,
    name,
    namespace: ctx.namespace,
    module: ctx.file,
    file: ctx.file,
    visibility: visibilityOf(words, 'internal'),
    isAbstract: words.includes('abstract'),
    typeParams,
    bases,
    implemented: null,
    members: [...positional, ...members],
    enumValues: kind === 'enum' ? enumValues(node) : [],
    attributes: csharpAttributes(node),
    tags: umlTags(leadingComments(node)),
    fluent: configuration(node, bases),
    snapshot: snapshotChains(node, bases),
    nullableContext: nullableAt(ctx, node.startPosition.row),
  };
}

/** Typerne i en node (og i indlejrede navnerum og typer). */
function collect(node: SyntaxNode, ctx: Context, out: CodeType[]): void {
  for (const child of children(node)) {
    const declared = KINDS[child.type];
    // `record struct` er en værditype; grammatikken bruger samme knude som for `record`.
    const kind =
      declared === 'record' && children(child).some((c) => c.type === 'struct')
        ? 'struct'
        : declared;
    if (kind) {
      out.push(declare(child, kind, ctx));
      const body = firstNamed(child, 'declaration_list');
      if (body)
        collect(
          body,
          {
            ...ctx,
            namespace: [ctx.namespace, field(child, 'name')?.text].filter(Boolean).join('.'),
          },
          out,
        );
    } else if (
      child.type === 'namespace_declaration' ||
      child.type === 'file_scoped_namespace_declaration'
    ) {
      const name = field(child, 'name')?.text ?? '';
      const inner = { ...ctx, namespace: [ctx.namespace, name].filter(Boolean).join('.') };
      // Et filbaseret navnerum gælder resten af filen, som er søskende til erklæringen.
      if (child.type === 'file_scoped_namespace_declaration') {
        ctx = inner;
      } else collect(firstNamed(child, 'declaration_list') ?? child, inner, out);
    }
  }
}

export function parseCSharp(root: SyntaxNode, file: string): CodeType[] {
  const types: CodeType[] = [];
  collect(root, { file, namespace: '', directives: nullableDirectives(root.text) }, types);
  return types;
}
