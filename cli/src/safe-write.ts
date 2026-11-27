// Writes a file inside a repository without ever following a symlink or leaving the root.
// `init` runs inside repositories the user may not control (a fresh clone), where `.github`,
// `.github/workflows` or the target file itself could be a symlink pointing anywhere on disk.
import { closeSync, constants, lstatSync, mkdirSync, openSync, realpathSync, writeSync } from 'node:fs';
import { isAbsolute, join, normalize, relative, sep } from 'node:path';

export class UnsafePathError extends Error {}

/** What is at `rel` under `root` today, judged without following symlinks. */
export function inspect(root: string, rel: string): 'missing' | 'file' | 'unsafe' {
  try {
    checkRel(rel);
    let cur = root;
    const parts = normalize(rel).split(sep);
    for (let i = 0; i < parts.length; i++) {
      cur = join(cur, parts[i]!);
      let st;
      try {
        st = lstatSync(cur);
      } catch {
        return 'missing';
      }
      if (st.isSymbolicLink()) return 'unsafe';
      const last = i === parts.length - 1;
      if (last ? !st.isFile() : !st.isDirectory()) return 'unsafe';
    }
    return 'file';
  } catch {
    return 'unsafe';
  }
}

/** Writes `content` to `rel` under `root`. Refuses symlinks anywhere on the path and paths outside `root`. */
export function safeWrite(root: string, rel: string, content: string, overwrite: boolean): void {
  checkRel(rel);
  const realRoot = realpathSync(root);
  const parts = normalize(rel).split(sep);
  let cur = root;
  for (const dir of parts.slice(0, -1)) {
    cur = join(cur, dir);
    let st;
    try {
      st = lstatSync(cur);
    } catch {
      mkdirSync(cur);
      st = lstatSync(cur);
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw new UnsafePathError(`${relative(root, cur)} is not a plain directory; refusing to write through it`);
  }
  const inside = relative(realRoot, realpathSync(cur));
  if (inside.startsWith('..') || isAbsolute(inside)) throw new UnsafePathError(`${rel} resolves outside ${root}`);
  const target = join(cur, parts.at(-1)!);
  let flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
  try {
    const st = lstatSync(target);
    if (st.isSymbolicLink() || !st.isFile()) throw new UnsafePathError(`${rel} is not a plain file; refusing to overwrite it`);
    if (!overwrite) throw new UnsafePathError(`${rel} exists`);
    flags = constants.O_WRONLY | constants.O_TRUNC | constants.O_NOFOLLOW;
  } catch (e) {
    if (e instanceof UnsafePathError) throw e;
  }
  const fd = openSync(target, flags, 0o644);
  try {
    writeSync(fd, content);
  } finally {
    closeSync(fd);
  }
}

function checkRel(rel: string): void {
  const n = normalize(rel);
  if (!rel || isAbsolute(rel) || n === '..' || n.startsWith(`..${sep}`) || n.split(sep).includes('..')) throw new UnsafePathError(`unsafe path: ${rel}`);
}
