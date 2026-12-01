// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { z } from 'zod';
import { UserError } from '../types';

export type Shape = Record<string, z.ZodType>;

/** Et MCP-værktøj uafhængigt af serveren, så det kan testes direkte. */
export interface Tool<S extends Shape = Shape> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly schema: S;
  readonly readOnly: boolean;
  run(args: z.infer<z.ZodObject<S>>): unknown;
}

export function defineTool<S extends Shape>(tool: Tool<S>): Tool<S> {
  return tool;
}

export const pathArg = z
  .string()
  .min(1)
  .describe(
    'Path to the .swerk file (relative paths are relative to the server working directory)',
  );

const point = z.object({ x: z.number(), y: z.number() });
export const pointArg = point.describe(
  'Position in diagram coordinates (center of the new element)',
);
export const positionArg = point.describe('New top-left position in diagram coordinates');

/** Resultatet som tekst til AI'en: strenge uændret, alt andet som kompakt JSON. */
export function asText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Forventede fejl bliver til beskeder AI'en kan rette sig efter; alt andet er en fejl i værktøjet. */
export function errorText(error: unknown): string {
  if (error instanceof UserError) return error.message;
  return `Internal error: ${error instanceof Error ? error.message : String(error)}`;
}
