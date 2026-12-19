// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Localized } from '@schemawerk/core';
import type { BoundaryKind, Shape } from '../constants';

/** Et element i eksemplet. `owner` er det system eller den container det hører til (udeladt: systemkonteksten). */
export interface ExampleNode {
  readonly id: string;
  readonly kind: 'person' | 'system' | 'container' | 'component' | 'boundary';
  readonly name: Localized;
  readonly technology?: Localized;
  readonly description?: Localized;
  readonly shape?: Shape;
  readonly external?: boolean;
  readonly icon?: string;
  readonly owner?: string;
  /** Den grænse elementet ligger i (indlejring). */
  readonly zone?: string;
  readonly boundaryKind?: BoundaryKind;
  readonly at: { readonly x: number; readonly y: number };
}

export interface ExampleLink {
  readonly from: string;
  readonly to: string;
  readonly label?: Localized;
  readonly technology?: Localized;
  readonly both?: boolean;
}

export interface C4Example {
  readonly id: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly nodes: readonly ExampleNode[];
  readonly links: readonly ExampleLink[];
}

export const both = (da: string, en: string): Localized => ({ da, en });
