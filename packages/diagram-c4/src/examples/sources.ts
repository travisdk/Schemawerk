// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { booking } from './booking-source';
import { webshop } from './webshop-source';

export type { C4Example, ExampleLink, ExampleNode } from './source-types';

export const C4_EXAMPLES = [webshop, booking] as const;
