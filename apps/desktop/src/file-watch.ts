// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Følger åbne filer ved at læse dem jævnligt (ingen ekstra Rust-afhængighed eller rettigheder).
 * En ændring meldes først, når den samme nye tekst er set i to aflæsninger i træk, så en fil
 * der skrives i flere stykker ikke meldes halv. Appens egne skrivninger registreres med
 * `remember` og meldes ikke.
 */
export interface FileWatcher {
  /** Noterer den tekst appen selv har læst eller skrevet, så den ikke melder den som en ændring. */
  remember(path: string, text: string): void;
  watch(path: string, onChange: (text: string) => void): () => void;
}

export function createFileWatcher(
  read: (path: string) => Promise<string>,
  intervalMs = 400,
): FileWatcher {
  const known = new Map<string, string>();
  return {
    remember: (path, text) => void known.set(path, text),
    watch(path, onChange) {
      let candidate: string | null = null;
      let reading = false;
      const tick = async () => {
        if (reading) return;
        reading = true;
        try {
          const text = await read(path);
          if (!known.has(path)) known.set(path, text);
          if (text === known.get(path)) candidate = null;
          else if (text === candidate) {
            known.set(path, text);
            candidate = null;
            onChange(text);
          } else candidate = text;
        } catch {
          // Filen er midlertidigt væk (omdøbes eller slettes): prøv igen ved næste aflæsning.
        } finally {
          reading = false;
        }
      };
      const timer = setInterval(() => void tick(), intervalMs);
      return () => clearInterval(timer);
    },
  };
}
