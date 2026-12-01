// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setLocale } from '@schemawerk/core';

// Importeres først i types.ts: diagramtypernes tekster læses, når de oprettes, så sproget
// skal være sat før. Standard er engelsk (stabilt for AI-værktøjer); SCHEMAWERK_LANG=da giver dansk.
setLocale(process.env.SCHEMAWERK_LANG ?? 'en');
