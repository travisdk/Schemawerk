// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Rect } from '@schemawerk/core';

/**
 * Hukommelse for den retvinklede linjeføring. Hver søgning gemmes under en
 * nøgle, der beskriver alt hvad resultatet afhænger af (ender, forhindringer
 * i udsnittet og allerede brugte stykker dér). Er intet af det ændret, genbruges
 * ruten; ellers beregnes den igen. Derfor kan en ændring kun få de forbindelser,
 * den faktisk berører, til at flytte sig.
 *
 * De mindst brugte poster glemmes, når der er flere end `limit`.
 */
export class RouteCache<T = unknown> {
  private readonly entries = new Map<string, T>();
  hits = 0;
  misses = 0;

  constructor(private readonly limit = 50_000) {}

  get size(): number {
    return this.entries.size;
  }

  /** Henter en post eller beregner og gemmer den. */
  get(key: string, compute: () => T): T {
    const cached = this.entries.get(key);
    if (cached !== undefined) {
      this.hits++;
      this.entries.delete(key);
      this.entries.set(key, cached);
      return cached;
    }
    this.misses++;
    const value = compute();
    this.entries.set(key, value);
    if (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    return value;
  }

  clear(): void {
    this.entries.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

const bits = new Float64Array(1);
const words = new Uint32Array(bits.buffer);

/**
 * En 64-bit hash (to uafhængige 32-bit-spor) af tal, ud fra deres præcise
 * bitmønster. Bruges til cachens nøgler, så de er korte og billige at lave.
 */
export class Hasher {
  private h1 = 0x811c9dc5;
  private h2 = 0x9e3779b9;

  numbers(...values: number[]): this {
    for (const value of values) {
      bits[0] = value;
      this.mix(words[0] ?? 0);
      this.mix(words[1] ?? 0);
    }
    return this;
  }

  rect(r: Rect): this {
    return this.numbers(r.x, r.y, r.width, r.height);
  }

  text(value: string): this {
    for (let i = 0; i < value.length; i++) this.mix(value.charCodeAt(i));
    return this;
  }

  parts(): [number, number] {
    return [this.h1 >>> 0, this.h2 >>> 0];
  }

  digest(): string {
    return `${(this.h1 >>> 0).toString(36)}.${(this.h2 >>> 0).toString(36)}`;
  }

  private mix(word: number): void {
    this.h1 = Math.imul(this.h1 ^ word, 0x01000193);
    this.h2 = Math.imul(this.h2 ^ word, 0x5bd1e995);
    this.h2 ^= this.h2 >>> 15;
  }
}
