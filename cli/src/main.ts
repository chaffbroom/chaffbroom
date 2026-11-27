/**
 * The npm package's one command: `init` writes the workflows; `winnow` and `tollbook` hand the
 * rest of the command line to the products' own CLIs, so the flags are exactly theirs.
 */
import { run as tollbook } from '../../tollbook/src/run.js';
import { run as winnow } from '../../winnow/src/run.js';
import { BRAND } from './brand.js';
import { init } from './init.js';

export const HELP = `${BRAND.suite} ${BRAND.version}: ${BRAND.winnow.displayName} and ${BRAND.tollbook.displayName} from one command.

Usage:
  ${BRAND.bin} init [--yes] [--dry-run] [--provider ID] ...   write the GitHub workflows (shows them first)
  ${BRAND.bin} winnow plan|apply [flags]                      orphaned preview environments
  ${BRAND.bin} tollbook pr|weekly|billing|prices [flags]      GitHub Actions cost per pull request
  ${BRAND.bin} <command> --help                               the flags of each command

  -h, --help | -v, --version

It calls only GitHub and your preview providers, with your own tokens from the environment.
Docs: ${BRAND.repoUrl}`;

export interface MainIO {
  cwd?: string;
  stdout?: (s: string) => void;
  stderr?: (s: string) => void;
}

/** Node 20 or newer: the products use APIs that older versions lack. */
export function nodeTooOld(version = process.versions.node): boolean {
  return Number(version.split('.')[0]) < 20;
}

export async function main(argv: string[], io: MainIO = {}): Promise<number> {
  const out = io.stdout ?? ((s) => process.stdout.write(s + '\n'));
  const err = io.stderr ?? ((s) => process.stderr.write(s + '\n'));
  if (nodeTooOld()) {
    err(`${BRAND.bin} needs Node 20 or newer (this is ${process.versions.node}).`);
    return 1;
  }
  const [command, ...rest] = argv;
  switch (command) {
    case 'winnow':
      return (await winnow(rest, io)).code;
    case 'tollbook':
      return (await tollbook(rest, io)).code;
    case 'init':
      return init(rest, io);
    case '-v':
    case '--version':
      out(BRAND.version);
      return 0;
    case undefined:
    case '-h':
    case '--help':
    case 'help':
      out(HELP);
      return 0;
    default:
      err(`${BRAND.bin}: unknown command "${command}"`);
      err(HELP);
      return 2;
  }
}
