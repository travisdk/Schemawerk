// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * En lille SQL-lexer: ord, citerede navne ("x", [x], `x`), strenge ('…' med
 * '' som escape, også N'…' og E'…'), tal og tegn. Kommentarer (-- og /* *\/)
 * springes over og tælles. Sætninger deles ved semikolon og ved GO på sin
 * egen linje (SQL Server).
 */

export type TokenKind = 'word' | 'ident' | 'string' | 'number' | 'punct';

export interface Token {
  readonly kind: TokenKind;
  /** Teksten som skrevet. */
  readonly text: string;
  /** Navnet uden citering (for ident) eller strengens indhold. */
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

export interface Lexed {
  readonly statements: Token[][];
  readonly comments: number;
  readonly batchSeparators: number;
}

const CLOSE: Record<string, string> = { '"': '"', '[': ']', '`': '`' };

function readQuoted(source: string, at: number, close: string): number {
  let i = at + 1;
  while (i < source.length) {
    if (source[i] === close) {
      // En fordoblet afslutning ('' eller "") er et escapet tegn.
      if (source[i + 1] === close && close !== ']') i += 2;
      else return i + 1;
    } else i++;
  }
  return source.length;
}

function isGoLine(source: string, start: number, end: number): boolean {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = source.indexOf('\n', end);
  const line = source.slice(lineStart, lineEnd < 0 ? source.length : lineEnd);
  return /^\s*GO\s*(?:\d+\s*)?;?\s*$/i.test(line);
}

const WORD_START = /[A-Za-z_\u00C0-\uFFFF@#$]/;
const WORD = /^[A-Za-z_\u00C0-\uFFFF@#$][A-Za-z0-9_\u00C0-\uFFFF@#$]*/;
const NUMBER = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/;
const PAIRS = ['::', '<>', '<=', '>=', '!=', '||'];

class Lexer {
  readonly statements: Token[][] = [];
  comments = 0;
  batchSeparators = 0;
  private current: Token[] = [];
  private i = 0;

  constructor(private readonly source: string) {}

  run(): Lexed {
    while (this.i < this.source.length) this.step();
    this.flush();
    return this;
  }

  /** Mellemrum, kommentarer og semikolon; ellers et token. */
  private step() {
    const c = this.source[this.i] ?? '';
    const next = this.source[this.i + 1] ?? '';
    if (/\s/.test(c)) this.i++;
    else if ((c === '-' && next === '-') || (c === '/' && next === '*')) this.comment(c === '-');
    else if (c === ';') {
      this.flush();
      this.i++;
    } else this.token(c, next);
  }

  private token(c: string, next: string) {
    if (c === "'" || (/[NnEe]/.test(c) && next === "'"))
      this.string(c === "'" ? this.i : this.i + 1);
    else if (CLOSE[c]) this.quotedName(CLOSE[c] ?? c);
    else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(next))) this.match(NUMBER, 'number');
    else if (WORD_START.test(c)) this.word();
    else this.punct();
  }

  private push(kind: TokenKind, end: number, value?: string) {
    const text = this.source.slice(this.i, end);
    this.current.push({ kind, text, value: value ?? text, start: this.i, end });
    this.i = end;
  }

  private flush() {
    if (this.current.length > 0) this.statements.push(this.current);
    this.current = [];
  }

  private comment(line: boolean) {
    const end = line ? this.source.indexOf('\n', this.i) : this.source.indexOf('*/', this.i + 2);
    this.i = end < 0 ? this.source.length : line ? end : end + 2;
    this.comments++;
  }

  private string(open: number) {
    const end = readQuoted(this.source, open, "'");
    this.push('string', end, this.source.slice(open + 1, end - 1).replace(/''/g, "'"));
  }

  private quotedName(close: string) {
    const end = readQuoted(this.source, this.i, close);
    this.push('ident', end, this.source.slice(this.i + 1, end - 1));
  }

  private match(pattern: RegExp, kind: TokenKind) {
    const text = pattern.exec(this.source.slice(this.i))?.[0] ?? this.source[this.i] ?? '';
    this.push(kind, this.i + text.length);
  }

  /** Et ord; GO alene på en linje er SQL Servers skilletegn mellem sætninger. */
  private word() {
    const text = WORD.exec(this.source.slice(this.i))?.[0] ?? '';
    const end = this.i + text.length;
    if (!/^GO$/i.test(text) || !isGoLine(this.source, this.i, end)) {
      this.push('word', end);
      return;
    }
    this.flush();
    this.batchSeparators++;
    const lineEnd = this.source.indexOf('\n', end);
    this.i = lineEnd < 0 ? this.source.length : lineEnd;
  }

  private punct() {
    const two = this.source.slice(this.i, this.i + 2);
    this.push('punct', this.i + (PAIRS.includes(two) ? 2 : 1));
  }
}

export function lex(source: string): Lexed {
  return new Lexer(source).run();
}

/** Er tokenet et bestemt (ucitieret) nøgleord? */
export const isWord = (token: Token | undefined, word: string) =>
  token?.kind === 'word' && token.text.toUpperCase() === word;

/** Et navn: ucitieret ord eller citeret navn. */
export const nameOf = (token: Token | undefined) =>
  token && (token.kind === 'word' || token.kind === 'ident') ? token.value : null;
