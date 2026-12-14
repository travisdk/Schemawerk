// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { ignoreBrokenPipe } from './io';

const failure = (code: string) => Object.assign(new Error(code), { code });

describe('ignoreBrokenPipe', () => {
  it('ignorerer en lukket pipe, men ikke andre fejl', () => {
    const stream = new EventEmitter();
    ignoreBrokenPipe(stream as unknown as NodeJS.WriteStream);
    expect(() => stream.emit('error', failure('EPIPE'))).not.toThrow();
    expect(() => stream.emit('error', failure('ENOSPC'))).toThrow('ENOSPC');
  });
});
