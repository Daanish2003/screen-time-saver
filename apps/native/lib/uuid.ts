/**
 * Client-generated row id (UUID v4 shape). Hermes has no `globalThis.crypto`, so this does not
 * depend on it; ids only need to be unique per device, not unguessable.
 */
export function newId(random: () => number = Math.random): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
