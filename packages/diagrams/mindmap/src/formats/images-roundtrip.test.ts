// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import type { DiagramDocument, ImportResources } from '@schemawerk/core';
import { fromFreeMind, toFreeMindBundle, freeMindReferences } from './freemind';
import { fromXmind } from './xmind';
import { toOpml } from './opml';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="10" height="10"/></svg>';
const svgBytes = strToU8(SVG);

/** Filer efter sti; alt andet findes ikke. */
function filesOf(files: Record<string, Uint8Array>): ImportResources {
  return { resolve: (path) => files[path] ?? null };
}

function imageNode(doc: DiagramDocument) {
  return doc.nodes.find((n) => n.data?.image !== undefined);
}

describe('FreeMind-billeder ved import', () => {
  it('ExternalObject finder filen relativt til .mm og skalerer efter SIZE', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="Images/x.svg" SIZE="0.5" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({ 'Images/x.svg': svgBytes }) });
    const node = imageNode(r.document);
    expect(node).toBeDefined();
    expect(node?.data?.imageWidth).toBe(100);
    expect(r.document.assets?.[String(node?.data?.image)]?.mime).toBe('image/svg+xml');
    expect(r.warnings).toEqual([]);
  });

  it('<img> i richcontent hentes med stien fra src', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><richcontent TYPE="NODE"><html><body><img src="pics/a.svg"/></body></html></richcontent></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({ 'pics/a.svg': svgBytes }) });
    expect(imageNode(r.document)).toBeDefined();
  });

  it('./ og URI-kodning i stien normaliseres', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="./Mine%20billeder/x.svg" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({ 'Mine billeder/x.svg': svgBytes }) });
    expect(imageNode(r.document)).toBeDefined();
  });

  it('kun det første billede bruges; de andre nævnes i advarslen', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="a.svg" NAME="ExternalObject"/><hook URI="b.svg" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({ 'a.svg': svgBytes, 'b.svg': svgBytes }) });
    expect(imageNode(r.document)).toBeDefined();
    expect(r.warnings.join(' ')).toContain('1 image(s)');
  });

  it('manglende fil giver advarsel med stien, og noden får intet billede', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="mangler.png" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({}) });
    expect(imageNode(r.document)).toBeUndefined();
    expect(r.warnings.join(' ')).toContain('Image file not found: mangler.png');
  });

  it('http og https hentes aldrig, de nævnes kun i advarslen', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="https://example.invalid/x.png" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text);
    expect(imageNode(r.document)).toBeUndefined();
    expect(r.warnings.join(' ')).toContain('https://example.invalid/x.png');
  });

  it('data:-URI importeres direkte', () => {
    const b64 = Buffer.from(SVG).toString('base64');
    const text = `<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="data:image/svg+xml;base64,${b64}" NAME="ExternalObject"/></node></map>`;
    const r = fromFreeMind(text);
    expect(imageNode(r.document)).toBeDefined();
  });

  it('en SVG med script springes ikke ind urenset: billedet renses, og scripts forsvinder', () => {
    const evil = strToU8(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="5" height="5"/></svg>',
    );
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="evil.svg" NAME="ExternalObject"/></node></map>';
    const r = fromFreeMind(text, { resources: filesOf({ 'evil.svg': evil }) });
    const node = imageNode(r.document);
    const asset = r.document.assets?.[String(node?.data?.image)];
    expect(asset).toBeDefined();
    const svg = new TextDecoder().decode(
      Uint8Array.from(atob(asset?.data ?? ''), (c) => c.charCodeAt(0)),
    );
    expect(svg).not.toContain('script');
  });

  it('eksport og import igen: billedfilen bevares med samme id', () => {
    const text =
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="x.svg" SIZE="0.5" NAME="ExternalObject"/></node></map>';
    const first = fromFreeMind(text, { resources: filesOf({ 'x.svg': svgBytes }) });
    const bundle = toFreeMindBundle(first.document);
    expect(bundle.files).toHaveLength(1);
    expect(bundle.files[0]?.path).toMatch(/^Images\/[0-9a-f]{24}\.svg$/);
    expect(bundle.text).toContain('URI="Images/');
    expect(bundle.text).toContain('SIZE="0.5"');
    expect(freeMindReferences(bundle.text)).toEqual([bundle.files[0]?.path]);
    const files = Object.fromEntries(bundle.files.map((f) => [f.path, f.bytes]));
    const again = fromFreeMind(bundle.text, { resources: filesOf(files) });
    expect(imageNode(again.document)?.data?.image).toBe(imageNode(first.document)?.data?.image);
    expect(imageNode(again.document)?.data?.imageWidth).toBe(100);
    expect(again.warnings).toEqual([]);
  });
});

describe('XMind-billeder ved import', () => {
  it('billedet i zip-filens resources-mappe bliver til node-billede', () => {
    const json = JSON.stringify([
      {
        title: 'S',
        rootTopic: {
          title: 'R',
          image: { src: 'xap:resources/a.svg' },
          children: { attached: [{ title: 'B' }] },
        },
      },
    ]);
    const bytes = zipSync({ 'content.json': strToU8(json), 'resources/a.svg': svgBytes });
    const r = fromXmind(bytes);
    expect(imageNode(r.document)).toBeDefined();
    expect(r.warnings).toEqual([]);
  });

  it('manglende resurs i XMind giver advarsel', () => {
    const json = JSON.stringify([
      { title: 'S', rootTopic: { title: 'R', image: { src: 'xap:resources/mangler.png' } } },
    ]);
    const r = fromXmind(zipSync({ 'content.json': strToU8(json) }));
    expect(imageNode(r.document)).toBeUndefined();
    expect(r.warnings.join(' ')).toContain('Image file not found: resources/mangler.png');
  });
});

describe('billeder i formater der ikke kan vise dem', () => {
  it('OPML udelader billeder og advarer med antallet', () => {
    const r = fromFreeMind(
      '<map version="freeplane 1.12.1"><node TEXT="A"><hook URI="data:image/svg+xml;base64,' +
        Buffer.from(SVG).toString('base64') +
        '" NAME="ExternalObject"/></node></map>',
    );
    const opml = toOpml(r.document);
    expect(opml).not.toContain('Images/');
  });
});
