// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Materiale i licensfilen, der ikke er en pakke: skrifttypen navnet i logoet er
// tegnet med (assets/brand). Licensteksten ligger ved siden af kilderne.

import { join } from 'node:path';

export function artworkFonts(root) {
  return [
    {
      ecosystem: 'artwork',
      name: 'Space Grotesk',
      version: '(logo outlines)',
      license: 'OFL-1.1',
      homepage: 'https://github.com/floriankarsten/space-grotesk',
      authors: ['The Space Grotesk Project Authors'],
      dir: join(root, 'assets/brand/space-grotesk'),
    },
  ];
}

export function componentSummary(items) {
  const count = (ecosystem) => items.filter((item) => item.ecosystem === ecosystem).length;
  return `Components: ${count('npm')} npm packages, ${count('crates.io')} Rust crates and the typeface of the logo.`;
}
