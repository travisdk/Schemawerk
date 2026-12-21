// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  appearanceArgs,
  groupFreeform,
  readDocumentFile,
  setFreeformAppearance,
  writeDocumentFile,
} from '../ops';
import { UserError } from '../types';
import type { Command } from './commands-doc';
import { line } from './io';

const setAppearanceCommand: Command = {
  name: 'set-appearance',
  summary: 'Change the look of freeform shapes and lines (fill, stroke, dash, font, opacity…)',
  usage:
    'schemawerk set-appearance <file.swerk> <element>[,<element>...] <key=value> [<key=value>...]',
  run(args, io) {
    const [file, list, ...pairs] = args;
    if (!file || !list || pairs.length === 0) throw new UserError(`Usage: ${this.usage}`);
    const refs = list.split(',').filter(Boolean);
    writeDocumentFile(
      file,
      setFreeformAppearance(readDocumentFile(file), refs, appearanceArgs(pairs)),
    );
    io.out(line(`Changed the appearance of ${refs.join(', ')}`));
    return 0;
  },
};

const groupCommand = (name: 'group' | 'ungroup'): Command => ({
  name,
  summary: name === 'group' ? 'Group freeform elements' : 'Ungroup freeform elements',
  usage: `schemawerk ${name} <file.swerk> <element> <element>...`,
  run(args, io) {
    const [file, ...refs] = args;
    if (!file || refs.length === 0) throw new UserError(`Usage: ${this.usage}`);
    writeDocumentFile(file, groupFreeform(readDocumentFile(file), refs, name === 'group'));
    io.out(line(`${name === 'group' ? 'Grouped' : 'Ungrouped'} ${refs.join(', ')}`));
    return 0;
  },
});

export const freeformCommands: readonly Command[] = [
  setAppearanceCommand,
  groupCommand('group'),
  groupCommand('ungroup'),
];
