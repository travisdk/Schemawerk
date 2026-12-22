// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  parseDocument,
  serializeDocument,
  type CodeClassChoices,
  type CodeImportOptions,
  type CodeUpdateResult,
  type DiagramDocument,
  type SourceFile,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { fixtureFiles } from '../focus/fixtures';
import { createCodeImportService } from '../service';
import { nodeWasm } from '../test-utils';

const service = createCodeImportService(nodeWasm);
const club = fixtureFiles('focus-clean');
const options: CodeImportOptions = {
  languages: ['csharp'],
  includePrivate: false,
  target: 'class',
};
const DOMAIN: CodeClassChoices = {
  languages: ['csharp'],
  includePrivate: false,
  foldInherited: false,
  filter: { focus: 'domain' },
};
const chosen = (filter: CodeClassChoices['filter'], extra: Partial<CodeClassChoices> = {}) => ({
  ...DOMAIN,
  ...extra,
  filter,
});

const update = (doc: DiagramDocument, choices?: CodeClassChoices, files: SourceFile[] = club) =>
  service.update(doc, files, options, choices);
const names = (doc: DiagramDocument) => doc.nodes.map((n) => n.text).sort();
const node = (doc: DiagramDocument, name: string) => {
  const found = doc.nodes.find((n) => n.text === name);
  if (!found) throw new Error(`No element ${name}`);
  return found;
};
const listed = ({ changes }: CodeUpdateResult, cause: 'choices' | 'code', kind: string) =>
  changes
    .filter((c) => (c.cause ?? 'code') === cause && c.kind === kind && c.element === 'class')
    .map((c) => c.name)
    .sort();

/** Importen med flyttet Member, en note og en klasse tegnet i hånden. */
async function edited(): Promise<DiagramDocument> {
  const { document } = await service.import(club, { ...options, filter: DOMAIN.filter });
  const member = node(document, 'Member');
  return {
    ...document,
    nodes: [
      ...document.nodes.map((n) =>
        n.id === member.id ? { ...n, data: { ...n.data, x: 1234, y: 888 } } : n,
      ),
      { id: 'note', type: 'uml.note', text: 'Husk', data: { x: 1500, y: 888 } },
      { id: 'idea', type: member.type, text: 'Idea', data: { x: 0, y: 2000 } },
    ],
    edges: [
      ...document.edges,
      { id: 'link', type: 'uml.note-link', source: 'note', target: member.id, data: {} },
    ],
    styles: { [member.id]: { color: 'red' } },
  };
}

function expectKept(before: DiagramDocument, after: DiagramDocument) {
  const member = node(before, 'Member');
  expect(node(after, 'Member')).toMatchObject({ id: member.id, data: { x: 1234, y: 888 } });
  expect(node(after, 'Husk')).toEqual(node(before, 'Husk'));
  expect(node(after, 'Idea')).toEqual(node(before, 'Idea'));
  expect(after.edges.some((e) => e.id === 'link')).toBe(true);
  expect(after.styles[member.id]).toEqual({ color: 'red' });
}

describe('opdatering med nye valg', () => {
  it('uden valg, eller med de samme, sker der ingenting', async () => {
    const current = await edited();
    for (const choices of [undefined, chosen({ focus: 'domain', roles: [], include: [] })]) {
      const result = await update(current, choices);
      expect(result.changes).toEqual([]);
      expect(result.choicesChanged).toBeUndefined();
      expect(result.document).toEqual(current);
    }
  });

  it('tilvalg og fravalg af en gruppe, som diagrammet husker efter gem og åbn', async () => {
    const current = await edited();
    const added = await update(current, chosen({ focus: 'domain', roles: ['domain-event'] }));
    expect(added.choicesChanged).toBe(true);
    expect(listed(added, 'choices', 'added')).toEqual([
      'BookingPlacedEvent',
      'DomainEvent',
      'IDomainEvent',
      'MemberSuspended',
      'SuspensionKind',
      'WelcomeSent',
    ]);
    expect(added.changes.filter((c) => !c.cause)).toEqual([]);
    expectKept(current, added.document);

    const reopened = parseDocument(serializeDocument(added.document));
    if (!reopened.ok) throw new Error('not reopened');
    expect(service.classChoicesOf(reopened.document)?.current.filter.roles).toEqual([
      'domain-event',
    ]);
    expect((await update(reopened.document)).changes).toEqual([]);

    const removed = await update(reopened.document, DOMAIN);
    expect(listed(removed, 'choices', 'removed')).toEqual(listed(added, 'choices', 'added'));
    expect(names(removed.document)).toEqual(names(current));
    expectKept(current, removed.document);
  });

  it('fokus fra domænemodel til datamodel og tilbage', async () => {
    const current = await edited();
    const data = await update(current, chosen({ focus: 'ef' }));
    expect(listed(data, 'choices', 'removed')).toEqual(['IAuditable', 'SuspensionReason']);
    expect(data.changes.filter((c) => c.kind === 'renamed')).toEqual([]);
    expectKept(current, data.document);

    const back = await update(data.document, DOMAIN);
    expect(listed(back, 'choices', 'added')).toEqual(['IAuditable', 'SuspensionReason']);
    expect(names(back.document)).toEqual(names(current));
    expectKept(current, back.document);
  });

  it('ændringer i koden holdes adskilt fra ændringer på grund af valgene', async () => {
    const current = await edited();
    const changed = club.map((f) =>
      f.path.endsWith('Entities/Member.cs')
        ? {
            ...f,
            text: f.text.replace(
              'public string Name',
              'public string Nickname { get; set; }\n    public string Name',
            ),
          }
        : f,
    );
    const result = await update(
      current,
      chosen({ focus: 'domain', roles: ['domain-service'] }),
      changed,
    );
    const members = result.changes.filter((c) => c.element === 'member');
    expect(members).toEqual([{ kind: 'added', element: 'member', name: 'Member.Nickname' }]);
    expect(listed(result, 'choices', 'added')).toEqual(['BookingService', 'IBookingService']);
  });

  it('private medlemmer og indfoldning kan slås til og fra igen', async () => {
    const current = await edited();
    const folded = await update(current, { ...DOMAIN, foldInherited: true });
    expect(listed(folded, 'choices', 'removed')).toEqual(['Entity<TId>']);
    expect(folded.changes.filter((c) => c.kind === 'added' && c.element === 'member')).not.toEqual(
      [],
    );
    expectKept(current, folded.document);
    const unfolded = await update(folded.document, DOMAIN);
    expect(names(unfolded.document)).toEqual(names(current));
    expect(node(unfolded.document, 'Member').data.attributes).toEqual(
      node(current, 'Member').data.attributes,
    );
  });

  it('husker valgene fra den første import, så der kan nulstilles til dem', async () => {
    const current = await edited();
    const first = await update(current, chosen({ focus: 'ef' }));
    const second = await update(first.document, chosen({ focus: 'all' }));
    const choices = service.classChoicesOf(second.document);
    expect(choices?.current.filter.focus).toBe('all');
    expect(choices?.imported.filter.focus).toBe('domain');
  });

  it('kun elementer mærket fra koden fjernes, når de fravælges', async () => {
    const current = await edited();
    const { document } = await update(
      current,
      chosen({ focus: 'projects', projects: [], roles: ['other'] }),
    ).catch(() => ({ document: current }));
    expect(names(document)).toEqual(expect.arrayContaining(['Husk', 'Idea']));
    const only = await update(
      current,
      chosen({ focus: 'domain', around: { types: ['Member'], depth: 0 } }),
    );
    expect(names(only.document)).toEqual(['Husk', 'Idea', 'Member']);
  });
});

describe('opdatering bevarer filens egne valg', () => {
  it('kildesti og linjevalg står uændret efter en opdatering', async () => {
    const before = await edited();
    const doc: DiagramDocument = {
      ...before,
      metadata: { ...before.metadata, codeSource: ['../src'] },
      styles: { ...before.styles, '@document': { routing: 'straight' } },
    };
    const { document } = await update(doc, chosen({ focus: 'all' }));
    expect(document.metadata.codeSource).toEqual(['../src']);
    expect(document.styles['@document']).toEqual({ routing: 'straight' });
    expect(document.id).toBe(doc.id);
  });
});
