// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { FluentArg, FluentCall, FluentChain } from './model';
import { children, field, firstNamed, named, unquote } from './tree';
import type { SyntaxNode } from './wasm';

/** Navnet på lambda-parameteren (`o => …`, `(o) => …`). */
function lambdaParam(lambda: SyntaxNode): string {
  const implicit = firstNamed(lambda, 'implicit_parameter');
  if (implicit) return implicit.text;
  const list = firstNamed(lambda, 'parameter_list');
  return (list ? firstNamed(list, 'parameter')?.namedChildren.at(-1)?.text : undefined) ?? '';
}

function lambdaBody(lambda: SyntaxNode): SyntaxNode | undefined {
  return children(lambda)
    .filter((c) => c.isNamed)
    .at(-1);
}

/** Medlemmerne et lambda-udtryk peger på: `o => o.Id` → Id; `o => new { o.A, o.B }` → A, B. */
function memberNames(lambda: SyntaxNode): string[] {
  const param = lambdaParam(lambda);
  const body = lambdaBody(lambda)?.text ?? '';
  const escaped = param.replace(/[$]/g, '\\$&');
  const names = [...body.matchAll(new RegExp(`\\b${escaped}\\s*\\.\\s*(\\w+)`, 'g'))].map(
    (m) => m[1] ?? '',
  );
  return names.filter(Boolean);
}

/** Kæderne en lambda konfigurerer (`a => { a.X(); }` eller `a => a.X()`); tom for `o => o.Id`. */
function lambdaChains(lambda: SyntaxNode): FluentChain[] {
  const body = lambdaBody(lambda);
  if (body?.type === 'block') return fluentChains(body, null);
  if (body?.type !== 'invocation_expression') return [];
  const calls = unwind(body).map((r) => r.call);
  return calls.length > 0 ? [{ entity: null, calls }] : [];
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0' };

/** Værdien af en C#-strengliteral: `\"` og `\\` i en almindelig, `""` i en ordret (`@"…"`). */
function stringValue(text: string): string {
  const body = unquote(text);
  if (text.startsWith('@')) return body.replace(/""/g, '"');
  return body.replace(/\\(.)/gs, (_, c: string) => ESCAPES[c] ?? c);
}

function parseArg(arg: SyntaxNode): FluentArg {
  const value = arg.namedChildren.at(-1);
  if (!value) return { kind: 'other', text: '' };
  switch (value.type) {
    case 'lambda_expression':
      return { kind: 'members', names: memberNames(value), body: lambdaChains(value) };
    case 'string_literal':
    case 'verbatim_string_literal':
      return { kind: 'string', value: stringValue(value.text) };
    case 'integer_literal':
      return { kind: 'number', value: Number(value.text) };
    case 'boolean_literal':
      return { kind: 'bool', value: value.text === 'true' };
    default: {
      const nameOf = /^nameof\((?:.*\.)?(\w+)\)$/.exec(value.text);
      return nameOf?.[1]
        ? { kind: 'string', value: nameOf[1] }
        : { kind: 'other', text: value.text };
    }
  }
}

interface RawCall {
  readonly call: FluentCall;
  readonly lambdas: readonly SyntaxNode[];
}

/**
 * Kaldene i en kæde `a.B().C(x)`, i den rækkefølge de står (tom hvis det ikke er en kæde). En udvidelsesmetode
 * kaldt statisk (`Npgsql…Extensions.UseHiLo(b.Property<int>("Id"), "seq")`, som i en ModelSnapshot) læses som
 * `b.Property<int>("Id").UseHiLo("seq")`.
 */
function unwind(node: SyntaxNode): RawCall[] {
  const calls: RawCall[] = [];
  let current: SyntaxNode | undefined = node;
  while (current?.type === 'invocation_expression') {
    const target = field(current, 'function');
    const argList = field(current, 'arguments');
    if (target?.type !== 'member_access_expression') break;
    const nameNode = field(target, 'name');
    const typeArgs = nameNode
      ? named(
          firstNamed(nameNode, 'type_argument_list') ?? nameNode,
          'identifier',
          'predefined_type',
          'generic_name',
          'qualified_name',
          'nullable_type',
          'array_type',
        ).map((n) => n.text)
      : [];
    const name =
      nameNode?.type === 'generic_name'
        ? (nameNode.namedChildren[0]?.text ?? '')
        : (nameNode?.text ?? '');
    const all = argList ? named(argList, 'argument') : [];
    const receiver = field(target, 'expression');
    const wraps = receiver?.type === 'identifier' && /^[A-Z]/.test(receiver.text);
    const inner = wraps ? all[0]?.namedChildren.at(-1) : undefined;
    const args = inner?.type === 'invocation_expression' ? all.slice(1) : all;
    calls.push({
      call: {
        name,
        typeArgs: nameNode?.type === 'generic_name' ? typeArgs : [],
        args: args.map(parseArg),
      },
      lambdas: args.flatMap((a) => named(a, 'lambda_expression')),
    });
    current = inner?.type === 'invocation_expression' ? inner : (receiver ?? undefined);
  }
  return calls.reverse();
}

/** Udtrykket i `var x = b.Property<int>("Id")…;` (ModelSnapshot gemmer kæden i en variabel). */
function initializerOf(statement: SyntaxNode): SyntaxNode | undefined {
  const declaration = firstNamed(statement, 'variable_declaration');
  const declarator = declaration ? firstNamed(declaration, 'variable_declarator') : undefined;
  return declarator ? children(declarator).find((c) => c.previousSibling?.type === '=') : undefined;
}

/**
 * Kæderne i en metodekrop (`OnModelCreating`, `Configure`). `entity` er den entitet kæderne hører til
 * hvis den allerede kendes; et `Entity<T>(…)`-kald sætter den og dens lambda-krop læses for sig.
 */
export function fluentChains(body: SyntaxNode, entity: string | null): FluentChain[] {
  const chains: FluentChain[] = [];
  for (const statement of named(body, 'expression_statement', 'local_declaration_statement')) {
    const expression =
      statement.type === 'local_declaration_statement'
        ? initializerOf(statement)
        : statement.namedChildren[0];
    const raw = expression ? unwind(expression) : [];
    if (raw.length === 0) continue;
    const first = raw[0];
    const named0 = first?.call.args[0];
    const entityName =
      first?.call.name === 'Entity'
        ? (first.call.typeArgs[0] ?? (named0?.kind === 'string' ? named0.value : undefined))
        : undefined;
    if (first && entityName) {
      const type = entityName;
      chains.push({ entity: type, calls: raw.slice(1).map((r) => r.call) });
      for (const lambda of first.lambdas) {
        const inner = lambdaBody(lambda);
        if (inner?.type === 'block') chains.push(...fluentChains(inner, type));
        else if (inner?.type === 'invocation_expression')
          chains.push({ entity: type, calls: unwind(inner).map((r) => r.call) });
      }
    } else {
      chains.push({ entity, calls: raw.map((r) => r.call) });
    }
  }
  // `Entity<T>()` uden flere kald registrerer stadig typen som entitet.
  return chains.filter((c) => c.calls.length > 0 || c.entity !== null);
}
