// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createTranslator } from '@schemawerk/core';
import { da } from './locales/da';
import { en } from './locales/en';

export const t = createTranslator({ en, da });

export type MessageKey = Parameters<typeof t>[0];
