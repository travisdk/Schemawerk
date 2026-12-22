// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportResult } from '@schemawerk/core';
import type { Attribute } from './entity';
import { parseIndexLine, type EntityIndex } from './indexes';
import { t } from './messages';
import { linkForeignKeysByName, modelToDocument, type ModelRelation } from './model';
import { cardinalityFromToken, RELATION_LINE, unquote } from './notation';

interface BuildingEntity {
  readonly name: string;
  readonly attributes: Attribute[];
  readonly indexes: EntityIndex[];
}

/**
 * Fælles opbygning for de tekstformater, der skrives linje for linje
 * (Mermaid, PlantUML): entiteter (også dem der kun nævnes i en relation),
 * en åben attributblok, relationer i crow's foot og advarsler for linjer der
 * ikke blev forstået. `finish` kobler fremmednøgler ud fra navnene.
 */
export class ModelBuilder {
  private readonly entities = new Map<string, BuildingEntity>();
  private readonly relations: ModelRelation[] = [];
  readonly warnings: string[] = [];
  /** Entiteten hvis attributblok er åben. */
  open: BuildingEntity | null = null;

  constructor(private readonly resolve: (raw: string) => string = unquote) {}

  entity(raw: string): BuildingEntity {
    const name = this.resolve(raw);
    const key = name.toLowerCase();
    const found = this.entities.get(key) ?? { name, attributes: [], indexes: [] };
    this.entities.set(key, found);
    return found;
  }

  /** Læser en relationslinje; false hvis linjen ikke er en. */
  relation(line: string): boolean {
    const m = RELATION_LINE.exec(line);
    const source = m && cardinalityFromToken(m[2] ?? '');
    const target = m && cardinalityFromToken(m[4] ?? '');
    if (!m?.[1] || !m[5] || !source || !target) return false;
    this.relations.push({
      source: this.entity(m[1]).name,
      target: this.entity(m[5]).name,
      sourceCardinality: source,
      targetCardinality: target,
      identifying: (m[3] ?? '').startsWith('-'),
      label: unquote((m[6] ?? '').trim()),
      foreignKey: null,
    });
    return true;
  }

  /** En linje i den åbne blok: `}` lukker, ellers læses en attribut. */
  blockLine(line: string, index: number, read: (line: string) => Attribute | null): void {
    if (line === '}') {
      this.open = null;
      return;
    }
    const parsedIndex = parseIndexLine(line);
    if (parsedIndex) {
      this.open?.indexes.push(parsedIndex);
      return;
    }
    const attribute = read(line);
    if (attribute) this.open?.attributes.push(attribute);
    else this.skip(line, index);
  }

  skip(line: string, index: number): void {
    this.warnings.push(t('import.skippedLine', { line: index + 1, text: line }));
  }

  finish(title: string): ImportResult {
    if (this.open) this.warnings.push(t('import.unclosedBlock', { name: this.open.name }));
    const model = linkForeignKeysByName({
      title,
      entities: [...this.entities.values()],
      relations: this.relations,
    });
    return { document: modelToDocument(model), warnings: this.warnings };
  }
}
