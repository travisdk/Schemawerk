// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Læser og skriver de to ikonbeholdere, så enkelte størrelser kan byttes ud:
// .ico (Windows, lag af PNG) og .icns (macOS, navngivne blokke).

export function icoImages(buffer) {
  return Array.from({ length: buffer.readUInt16LE(4) }, (_, i) => {
    const at = 6 + 16 * i;
    const offset = buffer.readUInt32LE(at + 12);
    return {
      size: buffer.readUInt8(at) || 256,
      data: buffer.subarray(offset, offset + buffer.readUInt32LE(at + 8)),
    };
  });
}

export function writeIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size % 256, at);
    header.writeUInt8(size % 256, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

export function icnsChunks(buffer) {
  const chunks = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at + 4);
    chunks.push({
      type: buffer.toString('latin1', at, at + 4),
      data: buffer.subarray(at + 8, at + length),
    });
    at += length;
  }
  return chunks;
}

export function writeIcns(chunks) {
  const block = (type, data) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  };
  return block('icns', Buffer.concat(chunks.map((c) => block(c.type, c.data))));
}
