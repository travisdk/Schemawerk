// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { displayVersion } from '@schemawerk/core';
import { VERSION } from '../version';
import { UserError } from '../types';
import { convertCommands } from './commands-convert';
import { imageCommands } from './commands-image';
import { syncCommands } from './commands-sync';
import { decorCommands } from './commands-decor';
import { freeformCommands } from './commands-freeform';
import { documentCommands, UsageError, type Command } from './commands-doc';
import { line, type Io } from './io';

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;

/** Kommandoer der kræver MCP-serveren (indlæses først ved brug, så resten starter hurtigt). */
const mcpCommand: Command = {
  name: 'mcp',
  summary: 'Start an MCP server on stdio (for Claude Code, Claude Desktop and other AI tools)',
  usage: 'schemawerk mcp',
  async run(args) {
    if (args.length > 0) throw new UsageError(`Unexpected argument: ${args[0]}`);
    const { runMcpServer } = await import('../mcp/server');
    await runMcpServer();
    return EXIT_OK;
  },
};

export const commands: readonly Command[] = [
  ...documentCommands,
  ...convertCommands,
  ...syncCommands,
  ...imageCommands,
  ...decorCommands,
  ...freeformCommands,
  mcpCommand,
];

function help(io: Io, version: string): void {
  io.out(line(`schemawerk ${displayVersion(version)}: read and edit .swerk diagrams`));
  io.out(line('\nUsage: schemawerk <command> [options]\n'));
  for (const c of commands) io.out(line(`  ${c.name.padEnd(10)}${c.summary}`));
  io.out(line('\nRun "schemawerk <command> --help" for the options of a command.'));
  io.out(line('Exit codes: 0 ok, 1 error or invalid document, 2 wrong usage.'));
}

/** Kører kommandoen og oversætter forventede fejl til exitkoder og beskeder. */
async function runCommand(command: Command, args: readonly string[], io: Io): Promise<number> {
  try {
    return await command.run(args, io);
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(line(`${error.message}\nUsage: ${command.usage}`));
      return EXIT_USAGE;
    }
    const message = error instanceof Error ? error.message : String(error);
    io.err(line(error instanceof UserError ? `Error: ${message}` : `Unexpected error: ${message}`));
    return EXIT_ERROR;
  }
}

/** Kører kommandolinjen og returnerer exitkoden. Kaster aldrig for forventede fejl. */
export async function run(argv: readonly string[], io: Io, version = VERSION): Promise<number> {
  const [name, ...rest] = argv;
  if (!name || name === '--help' || name === '-h' || name === 'help') {
    help(io, version);
    return name ? EXIT_OK : EXIT_USAGE;
  }
  if (name === '--version' || name === '-v') {
    io.out(line(displayVersion(version)));
    return EXIT_OK;
  }
  const command = commands.find((c) => c.name === name);
  if (!command) {
    io.err(line(`Unknown command "${name}". Run "schemawerk --help" for the commands.`));
    return EXIT_USAGE;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    io.out(line(`${command.summary}\n\n${command.usage}`));
    return EXIT_OK;
  }
  return runCommand(command, rest, io);
}
