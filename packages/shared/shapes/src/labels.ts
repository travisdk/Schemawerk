// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createTranslator } from '@schemawerk/core';
import type { ShapeId } from './geometry';
import { da } from './locales-da';
import { en } from './locales-en';

const t = createTranslator({ en, da });

/** Figurens navn på det valgte sprog (fælles for alle typer, der bruger figurerne). */
export const shapeLabel = (id: ShapeId): string => t(`shape.${id}`);
