// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ignoreBrokenPipe, processIo } from './cli/io';
import { run } from './cli/run';

ignoreBrokenPipe(process.stdout);
ignoreBrokenPipe(process.stderr);
process.exitCode = await run(process.argv.slice(2), processIo);
