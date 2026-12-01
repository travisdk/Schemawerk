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

function parseArg(arg: SyntaxNode): FluentArg {
  const value = arg.namedChildren.at(-1);
  if (!value) return { kind: 'other', text: '' };
  switch (value.type) {
    case 'lambda_expression':
      return { kind: 'members', names: memberNames(value) };
    case 'string_literal':
    case 'verbatim_string_literal':
      return { kind: 'string', value: unquote(value.text) };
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

/** Kaldene i en kæde `a.B().C(x)`, i den rækkefølge de står (tom hvis det ikke er en kæde). */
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
        ).map((n) => n.text)
      : [];
    const name =
      nameNode?.type === 'generic_name'
        ? (nameNode.namedChildren[0]?.text ?? '')
        : (nameNode?.text ?? '');
    const args = argList ? named(argList, 'argument') : [];
    calls.push({
      call: {
        name,
        typeArgs: nameNode?.type === 'generic_name' ? typeArgs : [],
        args: args.map(parseArg),
      },
      lambdas: args.flatMap((a) => named(a, 'lambda_expression')),
    });
    current = field(target, 'expression') ?? undefined;
  }
  return calls.reverse();
}

/**
 * Kæderne i en metodekrop (`OnModelCreating`, `Configure`). `entity` er den entitet kæderne hører til
 * hvis den allerede kendes; et `Entity<T>(…)`-kald sætter den og dens lambda-krop læses for sig.
 */
export function fluentChains(body: SyntaxNode, entity: string | null): FluentChain[] {
  const chains: FluentChain[] = [];
  for (const statement of named(body, 'expression_statement')) {
    const expression = statement.namedChildren[0];
    const raw = expression ? unwind(expression) : [];
    if (raw.length === 0) continue;
    const first = raw[0];
    if (first?.call.name === 'Entity' && first.call.typeArgs[0]) {
      const type = first.call.typeArgs[0];
      chains.push({ entity: type, calls: raw.slice(1).map((r) => r.call) });
      for (const lambda of first.lambdas) {
        const inner = lambdaBody(lambda);
        if (inner?.type === 'block') chains.push(...fluentChains(inner, type));
      }
    } else {
      chains.push({ entity, calls: raw.map((r) => r.call) });
    }
  }
  return chains.filter((c) => c.calls.length > 0);
}
