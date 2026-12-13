/**
 * Shared error reporter for fire-and-forget work (drains, mirrors). Reports in dev builds only and never
 * throws; the caller's queue stays intact because drains remove entries only after they were stored.
 */
type Sink = (message: string, error: unknown) => void;

const inDev = () => typeof __DEV__ !== "undefined" && __DEV__;

export function reporter(
  scope: string,
  opts: { enabled?: () => boolean; sink?: Sink } = {},
): (error: unknown) => void {
  const enabled = opts.enabled ?? inDev;
  const sink = opts.sink ?? ((m, e) => console.warn(m, e));
  return (error) => {
    if (enabled()) sink(`[${scope}] failed`, error);
  };
}
