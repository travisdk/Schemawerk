// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo } from 'react';
import type { CodeGenerator, CodeOption, DiagramDocument } from '@schemawerk/core';
import { suggestNamespace } from './code-namespace';
import { errorText } from './errors';

export type Settings = Record<string, string | boolean>;

/** Start-værdierne for generatorens indstillinger. */
function defaultsOf(options: readonly CodeOption[]): Settings {
  return Object.fromEntries(options.map((o) => [o.id, o.default]));
}

/** Genererer filerne; en fejl i generatoren vises i dialogen i stedet for at vælte den. */
export function generated(
  generator: CodeGenerator | undefined,
  doc: DiagramDocument,
  settings: Settings,
  fileName: string | null,
) {
  if (!generator) return null;
  try {
    return { ...generator.generate(doc, settings, { fileName }), error: null as string | null };
  } catch (e) {
    return { files: [], warnings: [], error: errorText(e) };
  }
}

/** Indstillingernes værdier: standard, namespace-forslaget og det brugeren har valgt. */
function settingsFor(
  generator: CodeGenerator | undefined,
  chosen: Record<string, Settings>,
  name: string | null,
): Settings {
  if (!generator) return {};
  return {
    ...defaultsOf(generator.options),
    ...namespaceSuggestion(generator.options, name),
    ...chosen[generator.id],
  };
}

/** Namespace-feltet foreslås ud fra filnavnet (eller titlen, hvis filen ikke er gemt). */
function namespaceSuggestion(
  options: readonly { readonly id: string }[],
  name: string | null,
): Settings {
  return options.some((o) => o.id === 'namespace') ? { namespace: suggestNamespace(name) } : {};
}

export function useCodeGeneration(
  generator: CodeGenerator | undefined,
  doc: DiagramDocument,
  settingsById: Record<string, Settings>,
  fileName: string | null,
) {
  const settings = useMemo(
    () => settingsFor(generator, settingsById, fileName ?? doc.metadata.title),
    [generator, settingsById, fileName, doc],
  );
  const result = useMemo(
    () => generated(generator, doc, settings, fileName),
    [generator, doc, settings, fileName],
  );
  return { settings, result };
}
