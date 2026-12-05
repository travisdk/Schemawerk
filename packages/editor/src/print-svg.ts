// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * En side-SVG som element til forhåndsvisning og udskrift. Dokumentets egne tekster og farver
 * ender i den, så alt der kunne køre kode eller hente noget udefra fjernes.
 */
export function svgElement(markup: string): Element {
  const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
  if (parsed.querySelector('parsererror')) throw new Error('Invalid page SVG');
  const root = parsed.documentElement;
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (element.localName === 'script' || element.localName === 'foreignObject') {
      element.remove();
      continue;
    }
    for (const { name, value } of [...element.attributes]) {
      const external = /(^|:)href$/i.test(name) && !/^(data:image\/|#)/i.test(value);
      if (/^on/i.test(name) || external) element.removeAttribute(name);
    }
  }
  return document.importNode(root, true);
}
