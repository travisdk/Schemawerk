// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readDocumentFile, setNodeImage, writeDocumentFile } from '../ops';
import { UserError } from '../types';
import { parse, type Command } from './commands-doc';
import { line } from './io';

const setImageCommand: Command = {
  name: 'set-image',
  summary: 'Set or remove the image of a mind map node or a freeform shape',
  usage:
    'schemawerk set-image <file.swerk> <node> <image-file|--remove>\n' +
    '  <node> is a node id or its exact text. Images: PNG, JPEG, WebP, GIF or SVG, at most 2 MB and 2048 px.',
  run(args, io) {
    const options = { remove: { type: 'boolean' } } as const;
    const count = args.filter((a) => !a.startsWith('-')).length;
    const { positionals, values } = parse(args, options, count);
    const remove = values.remove === true;
    const expected = remove ? 2 : 3;
    if (positionals.length !== expected)
      throw new UserError(
        'Usage: schemawerk set-image <file.swerk> <node> <image-file> (or --remove)',
      );
    const [file = '', node = '', image = ''] = positionals;
    const doc = readDocumentFile(file);
    const next = setNodeImage(doc, node, remove ? null : image);
    writeDocumentFile(file, next);
    io.out(line(remove ? `Removed the image of ${node}` : `Set the image of ${node}`));
    return 0;
  },
};

export const imageCommands: readonly Command[] = [setImageCommand];
