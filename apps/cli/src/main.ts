// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { processIo } from './cli/io';
import { run } from './cli/run';

process.exitCode = await run(process.argv.slice(2), processIo);
