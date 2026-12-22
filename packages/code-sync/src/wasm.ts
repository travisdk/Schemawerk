// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Language, Parser, type Node as SyntaxNode } from 'web-tree-sitter';
import type { CodeLanguage } from '@schemawerk/core';

export type { SyntaxNode };

/** Navnene på de wasm-filer parseren bruger; værten leverer indholdet (fra build'et, aldrig fra nettet). */
export type WasmName = 'runtime' | CodeLanguage;
export type WasmLoader = (name: WasmName) => Promise<Uint8Array>;

export interface CodeParser {
  parse(language: CodeLanguage, text: string): { root: SyntaxNode; hasErrors: boolean };
}

/**
 * Starter web-tree-sitter og indlæser grammatikkerne. Samme kode kører i browseren, i
 * desktop-appen og i Node; kun `load` er forskellig.
 */
export async function createCodeParser(load: WasmLoader): Promise<CodeParser> {
  const runtime = await load('runtime');
  await Parser.init({ wasmBinary: runtime });
  const languages = new Map<CodeLanguage, Language>();
  for (const id of ['csharp', 'typescript'] as const) {
    languages.set(id, await Language.load(await load(id)));
  }
  const parser = new Parser();
  return {
    parse(language, text) {
      const grammar = languages.get(language);
      if (!grammar) throw new Error(`Unsupported language: ${language}`);
      parser.setLanguage(grammar);
      const tree = parser.parse(text);
      if (!tree) throw new Error('The parser could not read the text.');
      return { root: tree.rootNode, hasErrors: tree.rootNode.hasError };
    },
  };
}
