// Copyright (c) 2026 Henrik Juhl. All rights reserved.
let counter = 0;

/**
 * Genererer et kort, unikt id. Kernen må ikke afhænge af DOM eller Node,
 * så vi bruger tid + tæller + tilfældighed i stedet for crypto.randomUUID.
 */
export function createId(prefix = 'n'): string {
  counter = (counter + 1) % 0x10000;
  const time = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0x100000000)
    .toString(36)
    .padStart(7, '0');
  return `${prefix}_${time}${counter.toString(36).padStart(3, '0')}${rand}`;
}
