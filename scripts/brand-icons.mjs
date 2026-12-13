#!/usr/bin/env node
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
//
// Laver alle ikonfiler ud fra assets/brand. Kør efter en ændring i ikonet:
//
//   node scripts/brand-icons.mjs
//
// Under 48 pixel bruges den forenklede udgave (icon-simple.svg), og i 16 og 24
// pixel den med de tykkeste streger (icon-small.svg). Tauri rasteriserer (resvg);
// de små lag i .ico og .icns byttes ud bagefter.

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icnsChunks, icoImages, writeIcns, writeIco } from './icon-containers.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '../..');
const WEB = join(ROOT, 'apps/web/public');
const ICONS = join(ROOT, 'apps/desktop/src-tauri/icons');
const tmp = mkdtempSync(join(tmpdir(), 'schemawerk-brand-'));

const source = (name) => readFileSync(join(ROOT, 'assets/brand', `${name}.svg`), 'utf8');
const inner = (svg) => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');

/** Ikonet på et lærred på 1024 med den margen, desktop-ikonet bruger (32 på hver side). */
const desktop = (name) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g transform="translate(32 32) scale(9.6)">${inner(source(name))}</g></svg>\n`;

function tauriIcon(svg, out, sizes) {
  const file = join(tmp, `${out}.svg`);
  writeFileSync(file, svg);
  const args = ['--filter', '@schemawerk/desktop', 'exec', 'tauri', 'icon', file, '-o'];
  const target = join(tmp, out);
  execFileSync('pnpm', [...args, target, ...(sizes ? ['-p', sizes.join(',')] : [])], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  return (name) => join(target, name);
}

const png = (dir, size) => readFileSync(dir(`${size}x${size}.png`));

/** Apple-ikonet fylder hele feltet; iOS runder selv hjørnerne. */
const fullBleed = source('icon').replace('rx="22" ', '');

function web() {
  const full = tauriIcon(source('icon'), 'web-full', [48]);
  const simple = tauriIcon(source('icon-simple'), 'web-simple', [32]);
  const small = tauriIcon(source('icon-small'), 'web-small', [16]);
  const apple = tauriIcon(fullBleed, 'web-apple', [180]);
  copyFileSync(join(ROOT, 'assets/brand/icon-small.svg'), join(WEB, 'favicon.svg'));
  writeFileSync(join(WEB, 'favicon-16x16.png'), png(small, 16));
  writeFileSync(join(WEB, 'favicon-32x32.png'), png(simple, 32));
  writeFileSync(join(WEB, 'favicon-48x48.png'), png(full, 48));
  writeFileSync(join(WEB, 'apple-touch-icon.png'), png(apple, 180));
}

function desktopIcons() {
  writeFileSync(join(ROOT, 'apps/desktop/app-icon.svg'), desktop('icon'));
  const all = tauriIcon(desktop('icon'), 'all');
  const extra = tauriIcon(desktop('icon'), 'extra', [48]);
  const simple = tauriIcon(desktop('icon-simple'), 'simple');
  const simplePng = tauriIcon(desktop('icon-simple'), 'simple-png', [32]);
  const small = tauriIcon(desktop('icon-small'), 'small');
  const smallPng = tauriIcon(desktop('icon-small'), 'small-png', [16, 24]);

  for (const name of ['128x128.png', '128x128@2x.png', '64x64.png', 'icon.png', 'StoreLogo.png'])
    copyFileSync(all(name), join(ICONS, name));
  for (const size of [71, 89, 107, 142, 150, 284, 310])
    copyFileSync(
      all(`Square${size}x${size}Logo.png`),
      join(ICONS, `Square${size}x${size}Logo.png`),
    );
  for (const name of ['32x32.png', 'Square30x30Logo.png', 'Square44x44Logo.png'])
    copyFileSync(simple(name), join(ICONS, name));
  writeFileSync(join(ICONS, '16x16.png'), png(smallPng, 16));
  writeFileSync(join(ICONS, '24x24.png'), png(smallPng, 24));
  writeFileSync(join(ICONS, '48x48.png'), png(extra, 48));

  const layers = icoImages(readFileSync(all('icon.ico'))).map((layer) => {
    if (layer.size >= 48) return layer;
    const data = layer.size === 32 ? png(simplePng, 32) : png(smallPng, layer.size);
    return { ...layer, data };
  });
  writeFileSync(join(ICONS, 'icon.ico'), writeIco(layers));

  // 16 pixel (is32 + maske) har de tykkeste streger; 32 pixel (il32 + maske og ic11) de forenklede.
  const from = { is32: small, s8mk: small, il32: simple, l8mk: simple, ic11: simple };
  const chunks = icnsChunks(readFileSync(all('icon.icns'))).map((chunk) => {
    const other = from[chunk.type];
    if (!other) return chunk;
    return icnsChunks(readFileSync(other('icon.icns'))).find((c) => c.type === chunk.type);
  });
  writeFileSync(join(ICONS, 'icon.icns'), writeIcns(chunks));
}

/** Geometrien til appen (packages/editor), så den tegner det samme som filerne. */
function editorPaths() {
  const logo = source('logo-light');
  const width = Number(/viewBox="0 0 (\d+) 100"/.exec(logo)?.[1]);
  const wordmark = [...(logo.split('<g fill="#17302e">')[1] ?? '').matchAll(/ d="([^"]+)"/g)];
  const [schema, werk] = wordmark.map((match) => match[1]);
  const text = `// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Genereret af scripts/brand-icons.mjs ud fra assets/brand; ret ikke i hånden.

export const ICON_FULL = '${inner(source('icon')).trim()}';
export const ICON_SIMPLE = '${inner(source('icon-simple')).trim()}';
export const ICON_SMALL = '${inner(source('icon-small')).trim()}';

/** Logoets bredde, når højden er 100. */
export const LOGO_WIDTH = ${width};
export const WORDMARK_SCHEMA = '${schema}';
export const WORDMARK_WERK = '${werk}';
`;
  const file = join(ROOT, 'packages/editor/src/brand-paths.ts');
  writeFileSync(file, text);
  execFileSync('pnpm', ['exec', 'prettier', '--write', file], { cwd: ROOT, stdio: 'ignore' });
}

try {
  editorPaths();
  web();
  desktopIcons();
  console.log('Ikonerne er skrevet ud fra assets/brand.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
