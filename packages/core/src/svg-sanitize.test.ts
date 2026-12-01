// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from './svg-sanitize';

const svg = (inner: string, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;

describe('sanitizeSvg: godkendt indhold bevares', () => {
  it('almindelige former, farver, transform og lokale referencer', () => {
    const clean = sanitizeSvg(
      svg(
        '<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect x="1" y="2" width="3" height="4" fill="url(#g)"/><text x="0" y="10">Hej</text>',
      ),
    );
    expect(clean).toContain('<rect');
    expect(clean).toContain('fill="url(#g)"');
    expect(clean).toContain('Hej');
    expect(clean).toContain('<linearGradient');
  });
});

describe('sanitizeSvg: ondsindet indhold fjernes eller afvises', () => {
  it('script-elementer fjernes', () => {
    const clean = sanitizeSvg(svg('<script>alert(1)</script><rect width="1" height="1"/>'));
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('alert');
    expect(clean).toContain('<rect');
  });

  it('event-attributter (onload, onclick m.fl.) fjernes', () => {
    const clean = sanitizeSvg(
      svg('<rect width="1" height="1" onclick="alert(1)" onmouseover="x()"/>', 'onload="alert(2)"'),
    );
    expect(clean).not.toMatch(/\bon[a-z]+=/i);
    expect(clean).not.toContain('alert');
  });

  it('foreignObject (HTML i SVG), <a> og <style> fjernes med alt under sig', () => {
    const clean = sanitizeSvg(
      svg(
        '<foreignObject><div>hej</div></foreignObject><a href="https://e.invalid"><rect width="1" height="1"/></a><style>rect{fill:url(http://e.invalid/x)}</style>',
      ),
    );
    expect(clean).not.toContain('foreignObject');
    expect(clean).not.toContain('<a');
    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('e.invalid');
  });

  it('eksterne referencer (href til andre adresser, og url() til eksterne ressourcer) fjernes', () => {
    const clean = sanitizeSvg(
      svg(
        '<use href="https://e.invalid/x.svg#a"/><rect width="1" height="1" fill="url(http://e.invalid/p.svg#q)"/>',
      ),
    );
    expect(clean).not.toContain('e.invalid');
  });

  it('javascript:-adresser fjernes, også i xlink:href', () => {
    const clean = sanitizeSvg(
      svg(
        '<use xlink:href="javascript:alert(1)"/><rect width="1" height="1" style="fill:expression(alert(1))"/>',
      ),
    );
    expect(clean).not.toContain('javascript');
    expect(clean).not.toContain('expression');
  });

  it('animationer, der kan skrive en href undervejs, fjernes', () => {
    const clean = sanitizeSvg(
      svg(
        '<set attributeName="href" to="javascript:alert(1)"/><animate attributeName="x" to="1"/><rect width="1" height="1"/>',
      ),
    );
    expect(clean).not.toContain('set');
    expect(clean).not.toContain('animate');
    expect(clean).not.toContain('javascript');
  });

  it('en DTD eller entitetserklæring (billion laughs, XXE) afvises helt', () => {
    expect(
      sanitizeSvg(
        '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>',
      ),
    ).toBeNull();
    expect(
      sanitizeSvg('<!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><svg>&b;</svg>'),
    ).toBeNull();
  });

  it('ikke-SVG og ødelagt XML giver null', () => {
    expect(sanitizeSvg('<html><body>hej</body></html>')).toBeNull();
    expect(sanitizeSvg('<svg><rect')).toBeNull();
    expect(sanitizeSvg('')).toBeNull();
  });
});
