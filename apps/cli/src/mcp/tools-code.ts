// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { codeFilter, FOCUSES, ROLES } from '../code-filter';
import { importFocused, readSourceFiles } from '../code-import';
import { writeDocumentFile } from '../ops';
import { withRememberedSource } from '../source-memory';
import { UserError } from '../types';
import { defineTool, pathArg } from './tool';

const names = (description: string) => z.array(z.string()).optional().describe(description);

export const importCodeTool = defineTool({
  name: 'import_code',
  title: 'Import code',
  description:
    'Create a .swerk file from C# or TypeScript source code (a file or folder): a class diagram (the classes), or with diagram "er" the database as an ER diagram (tables, columns, keys and indexes, read from EF Core). Class diagrams show the data model (the classes EF Core stores) by default, or the domain model when the code has no EF Core model; repositories, domain services, domain events, handlers, DTOs, controllers, tests and other infrastructure are left out and counted in "leftOut". The source folder is only read.',
  schema: {
    source: z.string().describe('Source file or folder to read'),
    path: pathArg,
    language: z.enum(['csharp', 'typescript', 'code']).optional().describe('Default: code (both)'),
    diagram: z.enum(['class', 'er']).optional(),
    focus: z
      .enum(FOCUSES as [string, ...string[]])
      .optional()
      .describe(
        'ef: Data model (EF Core), only the classes EF Core stores (what gets saved?). domain: Domain model (what is the system about?). projects: One or more projects. all: Everything. Omitted: ef when the code has an EF Core model, otherwise domain.',
      ),
    projects: names('Project names for the focus "projects"'),
    roles: names(`Left-out groups to include as well: ${ROLES.join(', ')}`),
    include: names('Branches to include, as Project/Namespace'),
    exclude: names('Branches to leave out, as Project/Namespace'),
    around: names('Only types close to these types'),
    depth: z.number().int().min(0).optional().describe('Relation steps from "around" (default 1)'),
    includePrivate: z.boolean().optional(),
    foldInherited: z
      .boolean()
      .optional()
      .describe('Class diagrams: show inherited members in the derived classes, not base classes'),
    hideBases: z
      .boolean()
      .optional()
      .describe(
        'Class diagrams: hide base classes that at least three others inherit from; the arrows go with them and the derived classes show the base name as stereotype',
      ),
    idReferences: z
      .enum(['association', 'by-id'])
      .optional()
      .describe(
        'Class diagrams: id references without a navigation are shown as a plain association (default) or an association with the stereotype «by id»',
      ),
    hideForeignKeys: z
      .boolean()
      .optional()
      .describe(
        'Class diagrams: hide foreign key fields that belong to a navigation (default true; pass false to show them)',
      ),
    overwrite: z.boolean().optional(),
  },
  readOnly: false,
  async run(input) {
    const { source, path, language = 'code', diagram, includePrivate, overwrite } = input;
    const { foldInherited, hideBases, focus, projects, roles, include, exclude, around, depth } =
      input;
    const filter = { focus, projects, roles, include, exclude, around, depth };
    if (existsSync(path) && !overwrite)
      throw new UserError(`${path} already exists. Pass overwrite: true to replace it.`);
    const { document, warnings, leftOut } = await importFocused(readSourceFiles(source), {
      languages: language === 'code' ? ['csharp', 'typescript'] : [language],
      includePrivate: includePrivate === true,
      foldInherited: foldInherited === true,
      hideBases: hideBases === true,
      idReferences: input.idReferences ?? 'association',
      hideForeignKeys: input.hideForeignKeys !== false,
      target: diagram ?? 'class',
      filter: codeFilter(filter),
    });
    writeDocumentFile(path, await withRememberedSource(document, path, [resolve(source)]));
    return { path, elements: document.nodes.length, leftOut, warnings };
  },
});

export const codeTools = [importCodeTool];
