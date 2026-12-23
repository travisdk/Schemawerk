// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Minimal W3C WebDriver-klient mod tauri-driver, der styrer den rigtige
 * desktop-app (WebKitGTK) via WebKitWebDriver. Ingen ekstra npm-pakker.
 */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitFor<T>(
  what: string,
  probe: () => Promise<T | null | undefined | false> | T | null | undefined | false,
  timeout = 10_000,
): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: unknown;
  for (;;) {
    try {
      const value = await probe();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    if (Date.now() > deadline)
      throw new Error(`Tidsfrist overskredet: ${what}${last ? ` (${String(last)})` : ''}`);
    await sleep(100);
  }
}

/** Reference til et DOM-element, som WebDriver returnerer det. */
export type ElementRef = Record<string, string>;

const elementId = (ref: ElementRef) => Object.values(ref)[0] as string;

export class Session {
  // Almindelige felter (ikke parameteregenskaber), så Node kan køre filen direkte.
  private readonly base: string;
  readonly id: string;

  private constructor(base: string, id: string) {
    this.base = base;
    this.id = id;
  }

  static async create(base: string, application: string): Promise<Session> {
    const response = await fetch(`${base}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        capabilities: {
          alwaysMatch: { browserName: 'wry', 'tauri:options': { application } },
        },
      }),
    });
    const body = (await response.json()) as { value: { sessionId?: string; message?: string } };
    if (!body.value.sessionId) throw new Error(`Ingen session: ${body.value.message ?? ''}`);
    return new Session(base, body.value.sessionId);
  }

  private async command<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.base}/session/${this.id}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = (await response.json()) as { value: T & { error?: string; message?: string } };
    if (!response.ok) {
      throw new Error(`${method} ${path}: ${json.value?.error ?? ''} ${json.value?.message ?? ''}`);
    }
    return json.value;
  }

  /** Kører et script i webview'et; `arguments` er tilgængelige som i WebDriver. */
  execute<T>(script: string, args: unknown[] = []): Promise<T> {
    return this.command<T>('POST', '/execute/sync', { script, args });
  }

  title(): Promise<string> {
    return this.command<string>('GET', '/title');
  }

  /** Første synlige element der matcher CSS og (valgfrit) starter med teksten. */
  async find(css: string, text?: string): Promise<ElementRef> {
    return waitFor(`element ${css}${text ? ` "${text}"` : ''}`, () =>
      this.execute<ElementRef | null>(
        `const [css, text] = arguments;
         return [...document.querySelectorAll(css)].find((el) =>
           el.getClientRects().length > 0 &&
           (text === null || el.textContent.trim().startsWith(text))) ?? null;`,
        [css, text ?? null],
      ),
    );
  }

  /**
   * Klik via DOM. WebKitWebDriver regner klikkoordinater forkert ved
   * skærmskalering (fx 140 %) og rammer så nabo-elementet; selve
   * brugerfladen dækkes i forvejen af Playwright-testene.
   */
  async click(ref: ElementRef): Promise<void> {
    await this.execute('arguments[0].click(); return true;', [ref]);
  }

  /** Fokuserer elementet og skriver teksten med rigtige tastetryk. */
  async type(ref: ElementRef, text: string): Promise<void> {
    await this.execute('arguments[0].focus(); return true;', [ref]);
    // WebKitWebDriver dropper "\n"; linjeskift sendes som WebDrivers Enter-tast.
    const keys = text.replace(/\n/g, '\uE007');
    await this.command('POST', `/element/${elementId(ref)}/value`, { text: keys });
  }

  async close(): Promise<void> {
    await this.command('DELETE', '');
  }
}

/** Starter tauri-driver og venter til den svarer. */
export async function startDriver(
  port: number,
  env: Readonly<Record<string, string>> = {},
): Promise<ChildProcess> {
  // Appen arver driverens miljø.
  const driver = spawn(join(homedir(), '.cargo/bin/tauri-driver'), ['--port', String(port)], {
    stdio: 'ignore',
    env: { ...process.env, ...env },
  });
  await waitFor('tauri-driver', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/status`).catch(() => null);
    return response?.ok ?? false;
  });
  return driver;
}

/** Hvad der mangler for at kunne køre desktop-testene (tom liste: alt er klar). */
export function missingTools(application: string): string[] {
  const missing: string[] = [];
  const has = (cmd: string) => {
    try {
      execFileSync('which', [cmd], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };
  // Kun på den virtuelle skærm fra run-headless.ts, aldrig på brugerens skærm.
  if (process.env.SCHEMAWERK_HEADLESS !== '1')
    missing.push('en virtuel skærm (kør pnpm test:desktop)');
  if (!existsSync(application)) missing.push(`appen (${application}); kør pnpm build:desktop`);
  if (!existsSync(join(homedir(), '.cargo/bin/tauri-driver')))
    missing.push('tauri-driver (cargo install tauri-driver)');
  if (!has('WebKitWebDriver')) missing.push('WebKitWebDriver (apt install webkit2gtk-driver)');
  if (!has('xdotool')) missing.push('xdotool');
  if (!has('xprop')) missing.push('xprop (apt install x11-utils)');
  return missing;
}

/** Vinduets type efter EWMH; tom, hvis vinduet er lukket i mellemtiden. */
function windowType(window: string): string {
  try {
    return execFileSync('xprop', ['-id', window, '_NET_WM_WINDOW_TYPE'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

/** Native vinduer (X11) betjenes med xdotool: de rigtige GTK-fildialoger og menugenveje. */
export const x11 = {
  run(...args: string[]): string {
    return execFileSync('xdotool', args, { encoding: 'utf8' }).trim();
  },
  /**
   * Appens synlige vinduer uden værktøjstip: GTK viser et tip som et selvstændigt vindue, når
   * musemarkøren tilfældigvis står over et element, og det er hverken en dialog eller et nyt vindue.
   */
  windows(pid: number): string[] {
    try {
      return x11
        .run('search', '--onlyvisible', '--pid', String(pid))
        .split('\n')
        .filter((window) => window && !windowType(window).includes('_TOOLTIP'));
    } catch {
      return [];
    }
  },
  name(window: string): string {
    return x11.run('getwindowname', window);
  },
  /** Fokus uden vindueshåndtering (Xvfb har ingen), så windowactivate ikke kan bruges. */
  activate(window: string): void {
    x11.run('windowfocus', '--sync', window);
  },
  key(...keys: string[]): void {
    x11.run('key', '--clearmodifiers', ...keys);
  },
  type(text: string): void {
    x11.run('type', '--delay', '15', text);
  },
};

/**
 * Venter på en ny GTK-fildialog fra appen og vælger stien: i en gem-dialog
 * erstattes filnavnet, i en åbn-dialog skrives stien i placeringsfeltet.
 */
export async function chooseFile(
  pid: number,
  known: readonly string[],
  path: string,
  kind: 'save' | 'open',
): Promise<void> {
  const dialog = await waitFor('fildialog', () => x11.windows(pid).find((w) => !known.includes(w)));
  x11.activate(dialog);
  await sleep(400);
  x11.key(kind === 'save' ? 'ctrl+a' : 'ctrl+l');
  await sleep(150);
  x11.type(path);
  await sleep(250);
  x11.key('Return');
  await waitFor('dialogen lukker', () => !x11.windows(pid).includes(dialog));
}

/**
 * Som `chooseFile`, men til en mappe: stien skrives i placeringsfeltet, og Enter åbner mappen;
 * står dialogen stadig, vælges mappen med endnu et Enter.
 */
export async function chooseDirectory(
  pid: number,
  known: readonly string[],
  path: string,
): Promise<void> {
  const dialog = await waitFor('mappedialog', () =>
    x11.windows(pid).find((w) => !known.includes(w)),
  );
  x11.activate(dialog);
  await sleep(400);
  x11.key('ctrl+l');
  await sleep(150);
  x11.type(`${path}/`);
  await sleep(250);
  // GTK foreslår en fortsættelse (markeret), når undermapperne begynder ens (`Shop.`); den fjernes.
  x11.key('Delete');
  await sleep(150);
  x11.key('Return');
  await sleep(600);
  if (x11.windows(pid).includes(dialog)) x11.key('Return');
  await waitFor('dialogen lukker', () => !x11.windows(pid).includes(dialog));
}

/**
 * Lukker de native dialoger, der stadig er åbne, så en fejlet test ikke efterlader et vindue til den
 * næste. Escape gentages, fordi en fildialog først lukker sit placeringsfelt.
 */
export async function closeDialogs(pid: number): Promise<void> {
  await waitFor('native dialoger lukker', () => {
    const open = x11.windows(pid).filter((w) => windowType(w).includes('_DIALOG'));
    const top = open.at(-1);
    if (!top) return true;
    x11.activate(top);
    x11.key('Escape');
    return false;
  });
}
