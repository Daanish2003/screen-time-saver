import { describe, expect, it } from "vitest";

import { checkinsDue } from "./intent-checkin";

const MIN = 60_000;
const note = (atMin: number, text = "check a recipe", pkg = "a.b") => ({
  id: `n${atMin}`,
  atMillis: atMin * MIN,
  pkg,
  note: text,
});

describe("checkinsDue", () => {
  it("lists notes whose Pass has ended and that were not yet answered, oldest first", () => {
    const out = checkinsDue({
      notes: [note(30), note(10)],
      now: 100 * MIN,
      passMs: 5 * MIN,
      seenUpTo: 0,
    });
    expect(out.map((n) => n.id)).toEqual(["n10", "n30"]);
  });

  it("leaves out a note whose Pass is still running", () => {
    const out = checkinsDue({ notes: [note(98)], now: 100 * MIN, passMs: 5 * MIN, seenUpTo: 0 });
    expect(out).toEqual([]);
  });

  it("leaves out notes at or before the dismissed time", () => {
    const out = checkinsDue({
      notes: [note(10), note(30)],
      now: 100 * MIN,
      passMs: 5 * MIN,
      seenUpTo: 10 * MIN,
    });
    expect(out.map((n) => n.id)).toEqual(["n30"]);
  });

  it("ignores blank notes", () => {
    const out = checkinsDue({
      notes: [note(10, "  ")],
      now: 100 * MIN,
      passMs: 5 * MIN,
      seenUpTo: 0,
    });
    expect(out).toEqual([]);
  });
});
