// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Translation } from '@schemawerk/core';
import type { en } from './en';

/** Danske tekster på selve siderne. */
export const da: Translation<typeof en> = {
  'page.number': 'Side {page} af {total}',
  'page.tile': 'Side {page} af {total} (række {row}, kolonne {column})',
};
