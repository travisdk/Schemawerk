// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { create, type Font } from 'fontkit';
import type { TextMeasurer } from '@schemawerk/core';
import type { AssetLoader } from './assets';
import { faceFor, FACES, FALLBACKS, type FaceId } from './faces';

export interface Loaded {
  readonly data: Uint8Array;
  readonly font: Font;
}

/** Et stykke tekst der tegnes med ét skriftsnit. */
export interface Run {
  readonly face: FaceId;
  readonly text: string;
}

/** Tegn der hører til det foregående (emoji-sammensætninger), så de ikke skiller en sekvens ad. */
const JOINERS = (code: number) =>
  code === 0x200d || code === 0x20e3 || (code >= 0x1f3fb && code <= 0x1f3ff);

const EMOJI_FIRST: readonly FaceId[] = ['emoji', ...FALLBACKS];

/**
 * De indlejrede skrifter. De hentes én gang og deles af alle eksporter; reserveskrifterne hentes
 * kun, når en tekst har tegn, Noto Sans ikke har.
 */
export class FontSet {
  private readonly loaded = new Map<FaceId, Loaded>();

  constructor(private readonly load: AssetLoader) {}

  private async fetch(face: FaceId): Promise<void> {
    if (this.loaded.has(face)) return;
    const data = await this.load(face);
    this.loaded.set(face, { data, font: create(data) });
  }

  /** Henter de snit teksterne kræver. Skal kaldes før måling og tegning. */
  async ensure(text: string): Promise<void> {
    await Promise.all(
      (['regular', 'semibold', 'bold', 'italic', 'semibolditalic'] as const).map((f) =>
        this.fetch(f),
      ),
    );
    let missing = [...new Set(text)]
      .map((c) => c.codePointAt(0) ?? 0)
      .filter((code) => code > 0x7f && !this.has('regular', code));
    for (const face of FALLBACKS) {
      if (missing.length === 0) return;
      await this.fetch(face);
      missing = missing.filter((code) => !this.has(face, code));
    }
    if (/\p{Emoji_Presentation}/u.test(text)) await this.fetch('emoji');
  }

  get(face: FaceId): Loaded {
    const loaded = this.loaded.get(face);
    if (!loaded) throw new Error(`Font not loaded: ${face}`);
    return loaded;
  }

  /** De hentede snit med deres CSS-navne. */
  faces() {
    return [...this.loaded].map(([id, { data }]) => ({ id, ...FACES[id], data }));
  }

  private has(face: FaceId, code: number): boolean {
    return this.loaded.get(face)?.font.hasGlyphForCodePoint(code) ?? false;
  }

  /** Deler teksten i stykker efter hvilket snit der har tegnene. */
  runs(text: string, weight: number, italic = false): Run[] {
    const primary = faceFor(weight, italic);
    const runs: { face: FaceId; text: string }[] = [];
    // Variationsvælgeren (farve-emoji) har ingen tegning i de indlejrede snit.
    for (const char of text.replace(/️/g, '')) {
      const code = char.codePointAt(0) ?? 0;
      const last = runs.at(-1);
      // Alt der bindes sammen med det foregående tegn, skal blive i samme snit.
      const joined = last && (JOINERS(code) || last.text.endsWith('\u200d'));
      const face = joined ? last.face : this.faceOf(char, code, primary);
      if (last?.face === face) last.text += char;
      else runs.push({ face, text: char });
    }
    return runs;
  }

  private faceOf(char: string, code: number, primary: FaceId): FaceId {
    if (this.has(primary, code)) return primary;
    // Billedtegn tages fra emoji-snittet, så sammensatte emoji ikke deles mellem to snit.
    const order = /\p{Emoji_Presentation}/u.test(char) ? EMOJI_FIRST : FALLBACKS;
    return order.find((f) => this.has(f, code)) ?? primary;
  }

  runWidth(run: Run, size: number): number {
    const { font } = this.get(run.face);
    return (font.layout(run.text).advanceWidth / font.unitsPerEm) * size;
  }

  width(text: string, size: number, weight: number, italic = false): number {
    return this.runs(text, weight, italic).reduce((sum, r) => sum + this.runWidth(r, size), 0);
  }

  /** Layoutets tekstmåler, så kasserne passer præcis til de indlejrede skrifter på alle maskiner. */
  measurer(): TextMeasurer {
    const cache = new Map<string, number>();
    return (text, font) => {
      const key = `${font.weight}|${font.size}|${text}`;
      let width = cache.get(key);
      if (width === undefined) {
        width = this.width(text, font.size, font.weight);
        cache.set(key, width);
      }
      return width;
    };
  }
}
