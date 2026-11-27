import { run } from './run.js';

const outcome = await run(process.argv.slice(2));
process.exitCode = outcome.code;
