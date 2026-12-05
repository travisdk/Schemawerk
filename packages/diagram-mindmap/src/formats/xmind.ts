// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult, ImportResources } from '@schemawerk/core';
import { t } from '../messages';
import { SkipCounter, withWarnings } from './skipped';
import { readZipEntries, isZip, UnsafeZipError } from './zip-safe';
import { parseXml } from './xml-safe';
import { rootFrom, topicOf } from './topics';
import { specToDocument, type MindMapSpec } from './spec';
import type { Sheet } from './xmind-shared';
import { zenSheets } from './xmind-zen';
import { xmlSheets } from './xmind-8';

/**
 * XMind (kun import). Både det nye format (zip med content.json) og XMind 8 (zip med content.xml).
 * Billeder hentes fra zip-filens resources-mappe. Ark vælges af brugeren; uden valg bruges det første.
 * Noter læses som tekst (ren tekst, og i XMind 8 også HTML). Links, markører der ikke findes i tabellen,
 * flydende emner, opsummeringer, rammer og relationer springes over med en samlet advarsel.
 */

interface Loaded {
  readonly sheets: Sheet[];
  readonly resources: ImportResources;
}

/** Ressourcerne i zip-filen: `xap:resources/x.png` findes som `resources/x.png`. */
function resourcesOf(entries: Map<string, Uint8Array>): ImportResources {
  return { resolve: (path) => entries.get(path) ?? null };
}

function loadSheets(bytes: Uint8Array): Loaded {
  if (!isZip(bytes))
    throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notZip') }));
  let entries: Map<string, Uint8Array>;
  try {
    entries = readZipEntries(
      bytes,
      (name) => name === 'content.json' || name === 'content.xml' || name.startsWith('resources/'),
    );
  } catch (error) {
    const message = error instanceof UnsafeZipError ? error.message : t('error.notZip');
    throw new Error(t('error.unreadable', { format: 'XMind', message }));
  }
  const resources = resourcesOf(entries);
  const json = entries.get('content.json');
  if (json) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(json));
    } catch {
      throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.notMap') }));
    }
    return { sheets: zenSheets(parsed), resources };
  }
  const xml = entries.get('content.xml');
  if (xml) {
    try {
      return { sheets: xmlSheets(parseXml(new TextDecoder().decode(xml))), resources };
    } catch (error) {
      throw new Error(
        t('error.unreadable', { format: 'XMind', message: (error as Error).message }),
      );
    }
  }
  throw new Error(t('error.unreadable', { format: 'XMind', message: t('error.noContent') }));
}

/** Ark-titler i en XMind-fil (til valg i importdialogen). Fejl for filer der ikke er XMind. */
export function xmindSheets(bytes: Uint8Array): string[] {
  return loadSheets(bytes).sheets.map((s) => s.title);
}

/** Importerer ét ark (indeks, standard 0) af en XMind-fil. */
export function fromXmind(
  bytes: Uint8Array,
  options: { readonly sheet?: number } = {},
): ImportResult {
  const { sheets, resources } = loadSheets(bytes);
  const sheet = sheets[options.sheet ?? 0];
  if (!sheet) throw new Error(t('error.noSheet', { n: (options.sheet ?? 0) + 1 }));
  const skipped = new SkipCounter();
  const problems: string[] = [];
  sheet.skipSheetLevel(skipped);
  const top = sheet.build({ skipped, resources, problems });
  const { root } = rootFrom([top], sheet.title || t('type.fallbackTitle'));
  const spec: MindMapSpec = {
    title: sheet.title || root.text || t('type.fallbackTitle'),
    root: topicOf(root),
  };
  return { document: specToDocument(spec), warnings: withWarnings(problems, skipped) };
}
