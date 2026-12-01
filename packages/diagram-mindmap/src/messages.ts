// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createTranslator } from '@schemawerk/core';
import { da } from './locales/da';
import { en } from './locales/en';

export const t = createTranslator({ en, da });

/** En gyldig oversættelsesnøgle (fejl der skal vises oversat). */
export type MessageKey = keyof typeof en;
