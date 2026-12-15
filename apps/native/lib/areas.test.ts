import { describe, expect, it } from "vitest";

import { groupByArea, validateAreaName, MAX_CUSTOM_AREAS, type Area } from "./areas";

const area = (id: string, position: number, hidden = false): Area => ({
  id,
  name: id,
  builtin: true,
  hidden,
  position,
});
const item = (id: string, areaId: string, done: boolean) => ({ id, areaId, done });

describe("groupByArea", () => {
  const areas = [area("body", 0), area("mind", 1), area("craft", 2, true)];

  it("groups in Area order with counts and a collapsed flag once all are done", () => {
    const groups = groupByArea(areas, [
      item("a", "mind", true),
      item("b", "body", false),
      item("c", "body", true),
      item("d", "mind", true),
    ]);
    expect(groups.map((g) => [g.area.id, g.done, g.total, g.collapsed])).toEqual([
      ["body", 1, 2, false],
      ["mind", 2, 2, true],
    ]);
  });

  it("renders nothing for empty and hidden Areas", () => {
    const groups = groupByArea(areas, [item("a", "craft", false)]);
    expect(groups).toEqual([]);
  });

  it("drops items whose Area is unknown", () => {
    expect(groupByArea(areas, [item("a", "ghost", false)])).toEqual([]);
  });
});

describe("validateAreaName", () => {
  const existing = [area("body", 0), area("mind", 1)];
  it("rejects blank, duplicate (any case) and over-long names", () => {
    expect(validateAreaName("  ", existing)).not.toBeNull();
    expect(validateAreaName("BODY", existing)).not.toBeNull();
    expect(validateAreaName("x".repeat(25), existing)).not.toBeNull();
    expect(validateAreaName("Novels", existing)).toBeNull();
  });
  it("allows two custom Areas", () => {
    expect(MAX_CUSTOM_AREAS).toBe(2);
  });
});
