// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  emptyMember,
  type CodeAttribute,
  type CodeMember,
  type CodeParam,
  type Visibility,
} from './model';
import {
  children,
  field,
  firstNamed,
  leadingComments,
  named,
  toAttribute,
  umlTags,
  unquote,
  visibilityOf,
} from './tree';
import type { SyntaxNode } from './wasm';

/** Typens tekst uden mellemrum omkring tegnsætning (`List <Item>` → `List<Item>`). */
const typeText = (node: SyntaxNode | undefined) => (node?.text ?? '').replace(/\s+/g, ' ').trim();

/** Værdien af et attributargument: strenge uden anførselstegn, `nameof(X)` som X. */
function attributeArg(arg: SyntaxNode): string {
  const parts = arg.namedChildren.filter((c): c is SyntaxNode => c !== null);
  const labelled = parts.length > 1 && children(arg).some((c) => c.type === '=' || c.type === ':');
  const value = parts.at(-1);
  const text = unquote(value?.text ?? '').replace(/^nameof\((?:.*\.)?(.*)\)$/, '$1');
  return labelled && parts[0] ? `${parts[0].text}=${text}` : text;
}

export function csharpAttributes(node: SyntaxNode): CodeAttribute[] {
  return named(node, 'attribute_list').flatMap((list) =>
    named(list, 'attribute').map((attribute) => {
      const name = (field(attribute, 'name') ?? attribute.namedChildren[0])?.text ?? '';
      const argList = firstNamed(attribute, 'attribute_argument_list');
      const args = argList ? named(argList, 'attribute_argument').map(attributeArg) : [];
      return toAttribute(name.split('.').pop() ?? name, args);
    }),
  );
}

export const modifierWords = (node: SyntaxNode): string[] =>
  named(node, 'modifier').map((m) => m.text);

function parameters(list: SyntaxNode | undefined): CodeParam[] {
  if (!list) return [];
  return named(list, 'parameter').map((p) => {
    const name = field(p, 'name')?.text ?? '';
    const defaultValue = children(p).find((c) => c.previousSibling?.type === '=')?.text ?? null;
    return {
      name,
      type: typeText(field(p, 'type')),
      optional: defaultValue !== null,
      defaultValue,
      ...(modifierWords(p).includes('this') ? { isThis: true } : {}),
    };
  });
}

/** Har en property en `set`- eller `init`-accessor? Udtryks-properties (`=>`) har ingen. */
const isWritable = (node: SyntaxNode) =>
  named(firstNamed(node, 'accessor_list') ?? node, 'accessor_declaration').some((a) =>
    children(a).some((c) => c.type === 'set' || c.type === 'init'),
  );

const base = (words: readonly string[], fallback: Visibility) => ({
  visibility: visibilityOf(words, fallback),
  isStatic: words.includes('static'),
  isAbstract: words.includes('abstract'),
  isReadonly: words.includes('readonly') || words.includes('const'),
});

// Bevidst forgrenet: ét sted der afgør, hvordan hver C#-medlemstype bliver et CodeMember.
/** Properties, felter, metoder og konstruktører i en klasse, et interface, en record eller en struct. */
export function csharpMembers(body: SyntaxNode, fallback: Visibility): CodeMember[] {
  const members: CodeMember[] = [];
  for (const node of body.namedChildren) {
    if (!node) continue;
    const words = modifierWords(node);
    const common = {
      ...base(words, fallback),
      attributes: csharpAttributes(node),
      tags: umlTags(leadingComments(node)),
    };
    if (node.type === 'property_declaration' || node.type === 'indexer_declaration') {
      if (node.type === 'indexer_declaration') continue;
      const initializer =
        firstNamed(node, 'arrow_expression_clause') ??
        children(node).find((c) => c.previousSibling?.type === '=');
      members.push({
        ...emptyMember('property', field(node, 'name')?.text ?? ''),
        ...common,
        type: typeText(field(node, 'type')),
        initializer: initializer ? initializer.text.replace(/^=>\s*/, '') : null,
        writable: isWritable(node),
      });
    } else if (node.type === 'field_declaration' || node.type === 'event_field_declaration') {
      const declaration = firstNamed(node, 'variable_declaration');
      const type = typeText(declaration ? field(declaration, 'type') : undefined);
      for (const d of declaration ? named(declaration, 'variable_declarator') : []) {
        const init = children(d).find((c) => c.previousSibling?.type === '=');
        members.push({
          ...emptyMember('field', field(d, 'name')?.text ?? d.namedChildren[0]?.text ?? ''),
          ...common,
          type,
          initializer: init?.text ?? null,
        });
      }
    } else if (node.type === 'method_declaration') {
      const typeParams = named(
        firstNamed(node, 'type_parameter_list') ?? node,
        'type_parameter',
      ).map((p) => p.text);
      const name = field(node, 'name')?.text ?? '';
      members.push({
        ...emptyMember(
          'method',
          typeParams.length > 0 ? `${name}<${typeParams.join(', ')}>` : name,
        ),
        ...common,
        type: typeText(field(node, 'returns') ?? field(node, 'type')),
        params: parameters(field(node, 'parameters') ?? firstNamed(node, 'parameter_list')),
      });
    } else if (node.type === 'constructor_declaration') {
      members.push({
        ...emptyMember('constructor', field(node, 'name')?.text ?? ''),
        ...common,
        params: parameters(field(node, 'parameters') ?? firstNamed(node, 'parameter_list')),
      });
    }
  }
  return members;
}

export { parameters as csharpParameters };
