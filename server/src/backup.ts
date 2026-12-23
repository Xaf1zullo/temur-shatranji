import fs from 'node:fs';
import path from 'node:path';
import type { GameDatabase } from './db.js';

const FILE_PATTERN = /^temur-\d{4}-\d{2}-\d{2}\.db$/;
const CHECK_EVERY_MS = 60 * 60 * 1000;

/** Saves today's copy unless it exists, then deletes the oldest ones beyond `keep` */
export function backupDatabase(db: GameDatabase, dir: string, keep = 14, now = new Date()): void {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `temur-${now.toISOString().slice(0, 10)}.db`);
  if (!fs.existsSync(target)) {
    // Write under another name first, so an interrupted copy never looks finished
    const partial = `${target}.partial`;
    fs.rmSync(partial, { force: true });
    db.backupTo(partial);
    fs.renameSync(partial, target);
  }

  const copies = fs.readdirSync(dir).filter((f) => FILE_PATTERN.test(f)).sort();
  for (const old of copies.slice(0, -keep)) {
    fs.rmSync(path.join(dir, old));
  }
}

/** Backs up now and once every day; a failure is reported and tried again an hour later */
export function startDailyBackups(
  db: GameDatabase,
  dir: string,
  onError: (err: unknown) => void,
): NodeJS.Timeout {
  const run = () => {
    try {
      backupDatabase(db, dir);
    } catch (err) {
      onError(err);
    }
  };
  run();
  return setInterval(run, CHECK_EVERY_MS).unref();
}
