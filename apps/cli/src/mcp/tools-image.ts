// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { z } from 'zod';
import { readDocumentFile, setNodeImage, validateDocument, writeDocumentFile } from '../ops';
import { defineTool, pathArg } from './tool';

export const setImageTool = defineTool({
  name: 'set_image',
  title: 'Set image',
  description:
    'Set or remove the image of a mind map node or a freeform shape. The image is read from a file on disk (PNG, JPEG, WebP, GIF or SVG, at most 2 MB and 2048 px on the longest side). The node is a node id or its exact text.',
  schema: {
    path: pathArg,
    node: z.string().min(1).describe('Node id or exact text'),
    imagePath: z
      .string()
      .min(1)
      .nullable()
      .describe('Image file to set, or null to remove the image'),
  },
  readOnly: false,
  run: ({ path, node, imagePath }) => {
    const doc = setNodeImage(readDocumentFile(path), node, imagePath);
    writeDocumentFile(path, doc);
    const issues = validateDocument(doc);
    return {
      node,
      image: imagePath === null ? 'removed' : 'set',
      ...(issues.length > 0 ? { issues } : {}),
    };
  },
});

export const imageTools = [setImageTool];
