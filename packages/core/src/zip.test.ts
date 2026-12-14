// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createZip, crc32 } from './zip';

describe('zip', () => {
  it('CRC-32 følger standardværdien', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  // fflate er en uafhængig udpakker. Testen starter bevidst intet eksternt program: opstarten af
  // python3 tog en gang over 5 sekunder på Windows i CI.
  it('en zip-fil kan udpakkes igen med et andet bibliotek, også med æøå i filnavne', () => {
    const files = [
      { path: 'Kunde.cs', text: 'class Kunde { /* æøå */ }\n' },
      { path: 'sub/Ørred.cs', text: 'class Ørred {}\n' },
    ];
    const unpacked = unzipSync(createZip(files));
    expect(Object.keys(unpacked)).toEqual(files.map((file) => file.path));
    for (const file of files)
      expect(strFromU8(unpacked[file.path] ?? new Uint8Array())).toBe(file.text);
  });

  // unzipSync tjekker ikke kontrolsummen, så den læses direkte i filens første lokale header.
  it('skriver filens CRC-32 i headeren', () => {
    const archive = createZip([{ path: 'a.txt', text: '123456789' }]);
    expect(new DataView(archive.buffer).getUint32(14, true)).toBe(0xcbf43926);
  });
});
