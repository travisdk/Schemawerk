// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** Mermaid-titlen skrives som front matter øverst i teksten. */
export function mermaidHeader(keyword: string, title: string): string[] {
  if (!title) return [keyword];
  // YAML: titler med specialtegn citeres, så fx " #" ikke læses som en kommentar.
  const safe = /^[^\s"'#:{}[\],&*!|>%@`-][^#:"]*$/.test(title) && !/\s$/.test(title);
  return ['---', `title: ${safe ? title : JSON.stringify(title)}`, '---', keyword];
}

/**
 * Deler en Mermaid-tekst i titel (fra front matter) og de øvrige linjer,
 * trimmet og uden tomme linjer, %%-kommentarer og selve diagramnøgleordet.
 */
export function readMermaid(
  text: string,
  keyword: RegExp,
  keepComment?: RegExp,
): { title: string; lines: string[] } {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  let title = '';
  const lines: string[] = [];
  let i = 0;
  while (i < raw.length && !(raw[i] ?? '').trim()) i++;
  if ((raw[i] ?? '').trim() === '---') {
    for (i++; i < raw.length && (raw[i] ?? '').trim() !== '---'; i++) {
      const m = /^title:\s*(.*)$/.exec((raw[i] ?? '').trim());
      const value = (m?.[1] ?? '').trim();
      if (!m) continue;
      if (value.startsWith('"')) {
        try {
          title = JSON.parse(value) as string;
        } catch {
          title = value.slice(1, -1);
        }
      } else title = value.replace(/^'|'$/g, '');
    }
    i++;
  }
  for (; i < raw.length; i++) {
    const line = (raw[i] ?? '').trim();
    if (!line || (line.startsWith('%%') && !keepComment?.test(line)) || keyword.test(line))
      continue;
    const titleLine = /^title(?::\s*|\s+)(.+)$/.exec(line);
    if (titleLine && !title) {
      title = titleLine[1] ?? '';
      continue;
    }
    lines.push(line);
  }
  return { title, lines };
}

/** Mermaid-tekster må ikke indeholde ; eller # råt; de skrives som entiteter. */
export function mermaidEscape(text: string): string {
  return text.replace(/[#;]/g, (c) => `#${c.charCodeAt(0)};`);
}

export function mermaidUnescape(text: string): string {
  return text.replace(/#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}
