/**
 * Resolves when `work` settles (success or failure) or after `maxMs`, whichever comes first.
 * Used to hold the launch splash until the database is ready without ever trapping the owner on it.
 */
export function settleWithin(work: Promise<unknown>, maxMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, maxMs);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    work.then(done, done);
  });
}

/** How long the launch splash may stay up waiting for the database. */
export const LAUNCH_MAX_MS = 3_000;
