// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** Første indholdslinje (over tomme linjer og %%-kommentarer, og over et frontmatter-afsnit). */
export function firstContentLine(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i]?.trim() !== '---') i++;
    i++;
  }
  for (; i < lines.length; i++) {
    const line = (lines[i] ?? '').trim();
    if (line !== '' && !line.startsWith('%%')) return line;
  }
  return '';
}
