// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  categoryArg,
  iconArg,
  markerArg,
  readDocumentFile,
  setDecor,
  writeDocumentFile,
  type DecorChange,
} from '../ops';
import { UserError } from '../types';
import type { Command } from './commands-doc';
import { line, type Io } from './io';

/** Argumenterne er positionelle: <fil> og de værdier kommandoen kræver, efterfulgt af en eller flere noder. */
function positionalsOf(args: readonly string[], usage: string, min: number): string[] {
  if (args.some((a) => a.startsWith('-')) || args.length < min)
    throw new UserError(`Usage: ${usage}`);
  return [...args];
}

/** Læser filen, ændrer elementerne og skriver kun filen når noget faktisk ændrer sig. */
function applyDecor(
  file: string,
  nodes: readonly string[],
  change: DecorChange,
  message: string,
  io: Io,
): number {
  const result = setDecor(readDocumentFile(file), nodes, change);
  if (result.changed) writeDocumentFile(file, result.doc);
  io.out(line(result.changed ? message : `Nothing changed for ${nodes.join(', ')}`));
  return 0;
}

const setMarkerCommand: Command = {
  name: 'set-marker',
  summary: 'Set a marker (priority, progress, flag, star, face or status) on nodes',
  usage: 'schemawerk set-marker <file.swerk> <marker> <node> [<node>...]',
  run(args, io) {
    const [file = '', marker = '', ...nodes] = positionalsOf(
      args,
      'schemawerk set-marker <file.swerk> <marker> <node> [<node>...]',
      3,
    );
    const markerId = markerArg(marker);
    return applyDecor(
      file,
      nodes,
      { kind: 'marker', markerId },
      `Set ${markerId} on ${nodes.join(', ')}`,
      io,
    );
  },
};

const clearMarkerCommand: Command = {
  name: 'clear-marker',
  summary: 'Remove the marker of one category from nodes',
  usage: 'schemawerk clear-marker <file.swerk> <category> <node> [<node>...]',
  run(args, io) {
    const [file = '', category = '', ...nodes] = positionalsOf(
      args,
      'schemawerk clear-marker <file.swerk> <category> <node> [<node>...]',
      3,
    );
    const categoryId = categoryArg(category);
    return applyDecor(
      file,
      nodes,
      { kind: 'clearCategory', category: categoryId },
      `Removed ${categoryId} from ${nodes.join(', ')}`,
      io,
    );
  },
};

const setIconCommand: Command = {
  name: 'set-icon',
  summary: 'Add an icon (Lucide name or emoji) to nodes, after the icons they already have',
  usage: 'schemawerk set-icon <file.swerk> <icon> <node> [<node>...]',
  run(args, io) {
    const [file = '', icon = '', ...nodes] = positionalsOf(
      args,
      'schemawerk set-icon <file.swerk> <icon> <node> [<node>...]',
      3,
    );
    const ref = iconArg(icon);
    return applyDecor(
      file,
      nodes,
      { kind: 'icons', refs: [ref] },
      `Added ${icon} to ${nodes.join(', ')}`,
      io,
    );
  },
};

const clearIconsCommand: Command = {
  name: 'clear-icons',
  summary: 'Remove all icons from nodes (markers stay)',
  usage: 'schemawerk clear-icons <file.swerk> <node> [<node>...]',
  run(args, io) {
    const [file = '', ...nodes] = positionalsOf(
      args,
      'schemawerk clear-icons <file.swerk> <node> [<node>...]',
      2,
    );
    return applyDecor(
      file,
      nodes,
      { kind: 'clearIcons' },
      `Removed icons from ${nodes.join(', ')}`,
      io,
    );
  },
};

export const decorCommands: readonly Command[] = [
  setMarkerCommand,
  clearMarkerCommand,
  setIconCommand,
  clearIconsCommand,
];
