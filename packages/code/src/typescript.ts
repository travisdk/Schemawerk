// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyMember,
  type CodeMember,
  type CodeParam,
  type CodeType,
  type EnumValue,
  type TypeKind,
  type Visibility,
} from './model';
import { normalizeNullable } from './type-text';
import { children, field, firstNamed, leadingComments, named, umlTags, unquote } from './tree';
import type { SyntaxNode } from './wasm';

/** Typen ud fra en startværdi, når der ikke er skrevet en (`= 0` → number, `new Set<string>()` → Set<string>). */
function inferType(initializer: SyntaxNode | undefined): string {
  if (!initializer) return 'any';
  switch (initializer.type) {
    case 'number':
      return 'number';
    case 'string':
    case 'template_string':
      return 'string';
    case 'true':
    case 'false':
      return 'boolean';
    case 'new_expression': {
      const ctor = field(initializer, 'constructor')?.text ?? '';
      const args = field(initializer, 'type_arguments')?.text ?? '';
      return ctor ? `${ctor}${args}` : 'any';
    }
    default:
      return 'any';
  }
}

/** Typeannotationens tekst uden det indledende kolon. */
function annotation(node: SyntaxNode | undefined): string {
  return normalizeNullable(
    (node?.text ?? '')
      .replace(/^\s*:\s*/, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

const tokens = (node: SyntaxNode) =>
  children(node)
    .filter((c) => !c.isNamed)
    .map((c) => c.type);

function visibilityOf(node: SyntaxNode, name: string): Visibility {
  if (name.startsWith('#')) return 'private';
  const modifier = firstNamed(node, 'accessibility_modifier')?.text;
  return modifier === 'private' || modifier === 'protected' ? modifier : 'public';
}

function parameters(list: SyntaxNode | undefined): CodeParam[] {
  if (!list) return [];
  return named(list, 'required_parameter', 'optional_parameter').map((p) => {
    const pattern = field(p, 'pattern');
    const rest = pattern?.type === 'rest_pattern';
    const name = (rest ? pattern.namedChildren[0]?.text : pattern?.text) ?? '';
    const value = field(p, 'value')?.text ?? null;
    const type = annotation(field(p, 'type'));
    return {
      name: rest ? `...${name}` : name,
      type,
      optional: p.type === 'optional_parameter' || value !== null,
      defaultValue: value,
    };
  });
}

function typeParamNames(node: SyntaxNode): string[] {
  const list = field(node, 'type_parameters') ?? firstNamed(node, 'type_parameters');
  return list ? named(list, 'type_parameter').map((p) => p.namedChildren[0]?.text ?? '') : [];
}

// Bevidst lang: ét sted der afgør, hvordan hver medlemstype i TypeScript bliver et CodeMember.
function member(node: SyntaxNode): CodeMember[] {
  const words = tokens(node);
  const nameNode = field(node, 'name');
  const name = nameNode?.text ?? '';
  const common = {
    visibility: visibilityOf(node, name),
    isStatic: words.includes('static'),
    isAbstract: words.includes('abstract') || node.type === 'abstract_method_signature',
    isReadonly: words.includes('readonly'),
    tags: umlTags(leadingComments(node)),
  };
  const optional = words.includes('?');
  if (node.type === 'public_field_definition' || node.type === 'property_signature') {
    const type = annotation(field(node, 'type')) || inferType(field(node, 'value'));
    return [
      {
        ...emptyMember('property', name.replace(/^#/, '')),
        ...common,
        type: optional ? `${type}?` : type,
        initializer: field(node, 'value')?.text ?? null,
      },
    ];
  }
  if (node.type === 'method_definition' && name === 'constructor') {
    const list = field(node, 'parameters');
    const props = list ? named(list, 'required_parameter', 'optional_parameter') : [];
    const params = parameters(list);
    const promoted = props.flatMap((p, i) => {
      const accessibility = firstNamed(p, 'accessibility_modifier');
      const isReadonly = tokens(p).includes('readonly');
      const param = params[i];
      if (!param || (!accessibility && !isReadonly)) return [];
      return [
        {
          ...emptyMember('property', param.name),
          type: param.optional ? `${param.type}?` : param.type,
          visibility: (accessibility?.text ?? 'public') as Visibility,
          isReadonly,
        },
      ];
    });
    return [{ ...emptyMember('constructor', name), ...common, params }, ...promoted];
  }
  if (
    node.type === 'method_definition' ||
    node.type === 'method_signature' ||
    node.type === 'abstract_method_signature'
  ) {
    const accessor = words.includes('get') || words.includes('set');
    if (accessor) {
      // Et accessor-par bliver til én property (typen er getterens returtype eller setterens parameter).
      const type = words.includes('get')
        ? annotation(field(node, 'return_type'))
        : (parameters(field(node, 'parameters'))[0]?.type ?? '');
      return [{ ...emptyMember('property', name), ...common, type: type || 'any' }];
    }
    const generics = typeParamNames(node);
    return [
      {
        ...emptyMember('method', generics.length > 0 ? `${name}<${generics.join(', ')}>` : name),
        ...common,
        type: annotation(field(node, 'return_type')) || 'void',
        params: parameters(field(node, 'parameters')),
      },
    ];
  }
  return [];
}

/** Properties fra getter og setter med samme navn bliver til én. */
function mergeAccessors(members: CodeMember[]): CodeMember[] {
  const seen = new Set<string>();
  return members.filter((m) => {
    if (m.kind !== 'property') return true;
    const key = `${m.name}|${m.isStatic}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function heritage(node: SyntaxNode): { bases: string[]; implemented: string[] } {
  const clause = firstNamed(node, 'class_heritage');
  const extend = clause ? firstNamed(clause, 'extends_clause') : undefined;
  const implement = clause ? firstNamed(clause, 'implements_clause') : undefined;
  const typesOf = (c: SyntaxNode | undefined) =>
    c
      ? c.namedChildren
          .filter((n): n is SyntaxNode => n !== null && n.type !== 'type_arguments')
          .map((n) => n.text)
      : [];
  const extendsType = firstNamed(node, 'extends_type_clause');
  return { bases: [...typesOf(extend), ...typesOf(extendsType)], implemented: typesOf(implement) };
}

function enumValues(node: SyntaxNode): EnumValue[] {
  const body = firstNamed(node, 'enum_body');
  if (!body) return [];
  return body.namedChildren.flatMap((c) => {
    if (!c) return [];
    if (c.type === 'enum_assignment') {
      const value = field(c, 'value');
      return [{ name: field(c, 'name')?.text ?? '', value: value?.text ?? null }];
    }
    return c.type === 'property_identifier' || c.type === 'string'
      ? [{ name: unquote(c.text), value: null }]
      : [];
  });
}

interface Context {
  readonly file: string;
  readonly namespace: string;
}

function declare(node: SyntaxNode, kind: TypeKind, exported: boolean, ctx: Context): CodeType {
  const body = firstNamed(node, 'class_body', 'interface_body', 'object_type');
  const parts = heritage(node);
  const name = field(node, 'name')?.text ?? '';
  // Konstruktører hedder det samme som klassen (som i C# og i klassediagrammer).
  const members = (
    body ? mergeAccessors(body.namedChildren.flatMap((c) => (c ? member(c) : []))) : []
  ).map((m) => (m.kind === 'constructor' ? { ...m, name } : m));
  const module = ctx.file.replace(/\.(d\.)?[cm]?tsx?$/, '');
  return {
    language: 'typescript',
    kind,
    name,
    namespace: ctx.namespace,
    module,
    file: ctx.file,
    visibility: exported ? 'public' : 'internal',
    isAbstract: node.type === 'abstract_class_declaration',
    typeParams: typeParamNames(node),
    bases: parts.bases,
    implemented: parts.implemented,
    members,
    enumValues: kind === 'enum' ? enumValues(node) : [],
    attributes: [],
    tags: umlTags(leadingComments(node.parent?.type === 'export_statement' ? node.parent : node)),
    fluent: [],
    snapshot: [],
    nullableEnabled: false,
  };
}

const KINDS: Record<string, TypeKind> = {
  class_declaration: 'class',
  abstract_class_declaration: 'class',
  interface_declaration: 'interface',
  enum_declaration: 'enum',
};

function collect(node: SyntaxNode, ctx: Context, out: CodeType[], exported = false): void {
  for (const child of children(node)) {
    const kind = KINDS[child.type];
    if (kind) out.push(declare(child, kind, exported, ctx));
    else if (child.type === 'type_alias_declaration') {
      // `type Point = { x: number }` er i praksis et interface; unioner og andre aliasser springes over.
      const value = field(child, 'value');
      if (value?.type === 'object_type') {
        out.push({
          ...declare(child, 'interface', exported, ctx),
          members: mergeAccessors(value.namedChildren.flatMap((c) => (c ? member(c) : []))),
        });
      }
    } else if (child.type === 'export_statement') collect(child, ctx, out, true);
    else if (child.type === 'ambient_declaration') collect(child, ctx, out, exported);
    else if (child.type === 'internal_module' || child.type === 'module') {
      const name = field(child, 'name')?.text ?? '';
      const body = firstNamed(child, 'statement_block');
      if (body)
        collect(body, { ...ctx, namespace: [ctx.namespace, name].filter(Boolean).join('.') }, out);
    } else if (child.type === 'expression_statement') collect(child, ctx, out);
  }
}

export function parseTypeScript(root: SyntaxNode, file: string): CodeType[] {
  const types: CodeType[] = [];
  collect(root, { file, namespace: '' }, types);
  return types;
}
