// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFile } from '@schemawerk/core';
import { parseCSharp } from './csharp';
import type { CodeType } from './model';
import { nodeWasm } from './test-utils';
import { parseTypeScript } from './typescript';
import { createCodeParser, type CodeParser } from './wasm';

let shared: Promise<CodeParser> | null = null;
export const testParser = () => (shared ??= createCodeParser(nodeWasm));

export async function csharpTypes(source: string, file = 'T.cs'): Promise<CodeType[]> {
  return parseCSharp((await testParser()).parse('csharp', source).root, file);
}

export async function tsTypes(source: string, file = 't.ts'): Promise<CodeType[]> {
  return parseTypeScript((await testParser()).parse('typescript', source).root, file);
}

export async function typesOf(files: readonly SourceFile[]): Promise<CodeType[]> {
  const parser = await testParser();
  return files.flatMap((f) =>
    f.path.endsWith('.cs')
      ? parseCSharp(parser.parse('csharp', f.text).root, f.path)
      : parseTypeScript(parser.parse('typescript', f.text).root, f.path),
  );
}
