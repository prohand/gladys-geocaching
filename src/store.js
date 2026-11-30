// -----------------------------------------------------------------------------
// Tiny JSON persistence under /data, the only writable volume of the container.
//
// It keeps the last snapshot of the account so a restart does not lose (nor
// replay) a scene trigger: "3 new finds" is computed against the snapshot
// read before the restart. Never the tokens: they live in the Gladys config.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export function createFileStore(path) {
  return {
    async load() {
      try {
        return JSON.parse(await readFile(path, 'utf8'));
      } catch {
        // Missing or corrupt file: start from scratch, nothing to replay.
        return null;
      }
    },
    async save(value) {
      await mkdir(dirname(path), { recursive: true });
      // Write then rename: a crash mid-write never leaves half a file.
      const temporary = `${path}.tmp`;
      await writeFile(temporary, JSON.stringify(value));
      await rename(temporary, path);
    },
  };
}

/** The same interface in memory, for the tests. */
export function createMemoryStore(initial = null) {
  let value = initial;
  return {
    async load() {
      return value;
    },
    async save(next) {
      value = next;
    },
  };
}
