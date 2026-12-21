// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { z } from 'zod';
import { readDocumentFile, setFreeformAppearance, groupFreeform, writeDocumentFile } from '../ops';
import { defineTool, pathArg } from './tool';

const elementsArg = z
  .array(z.string().min(1))
  .min(1)
  .describe('Element ids or exact texts; line ids for lines');

export const setAppearanceTool = defineTool({
  name: 'set_appearance',
  title: 'Set appearance (freeform)',
  description:
    'Change the look of freeform diagram shapes and lines: fill and stroke (palette id like blue/teal/green/amber/purple/red, or #rrggbb), strokeWidth, dash (solid/dashed/dotted), fontSize, bold, italic, align (left/center/right), valign (top/middle/bottom) and opacity (0 to 1). Lines have no fill. Use update_relations for line shape and arrow ends.',
  schema: {
    path: pathArg,
    elements: elementsArg,
    fill: z.string().optional(),
    stroke: z.string().optional(),
    strokeWidth: z.number().optional(),
    dash: z.enum(['solid', 'dashed', 'dotted']).optional(),
    fontSize: z.number().optional(),
    bold: z.boolean().optional(),
    italic: z.boolean().optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    valign: z.enum(['top', 'middle', 'bottom']).optional(),
    opacity: z.number().min(0).max(1).optional(),
  },
  readOnly: false,
  run: ({ path, elements, ...appearance }) => {
    writeDocumentFile(path, setFreeformAppearance(readDocumentFile(path), elements, appearance));
    return { action: 'set appearance', elements };
  },
});

export const groupElementsTool = defineTool({
  name: 'group_elements',
  title: 'Group or ungroup (freeform)',
  description:
    'Group at least two freeform elements so they move and scale as one, or ungroup them (group: false).',
  schema: { path: pathArg, elements: elementsArg, group: z.boolean().default(true) },
  readOnly: false,
  run: ({ path, elements, group }) => {
    writeDocumentFile(path, groupFreeform(readDocumentFile(path), elements, group));
    return { action: group ? 'group' : 'ungroup', elements };
  },
});

export const freeformTools = [setAppearanceTool, groupElementsTool];
