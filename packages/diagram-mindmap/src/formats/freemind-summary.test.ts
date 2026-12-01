// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { fromFreeMind, specOf, describeSpec } from './index';

describe('FreeMind: opsummeringer', () => {
  it('en opsummering (hook SummaryNode) springes over med en advarsel, og dens tekst bliver ikke til et emne', () => {
    const xml = `<map version="freeplane 1.12.1"><node TEXT="Rod">
      <node TEXT="A"/>
      <node TEXT="" POSITION="left"><hook NAME="SummaryNode"/><node TEXT="Summary node (accolade)"/></node>
      <node TEXT="B"/>
    </node></map>`;
    const r = fromFreeMind(xml);
    expect(describeSpec(specOf(r.document).root).join('|')).not.toContain('Summary');
    expect(describeSpec(specOf(r.document).root).join('|')).not.toContain('...');
    expect(r.warnings.join(' ')).toBe(
      'Left out 1 thing(s) that the mind map cannot show: 1 summary(ies).',
    );
  });
});
