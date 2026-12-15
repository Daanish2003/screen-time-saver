import { describe, expect, it } from "vitest";

import { feedbackFor } from "./feedback";

const normal = { silent: false, reduceMotion: false };

describe("feedbackFor", () => {
  it("gives a rich haptic and sound on a level-up", () => {
    expect(feedbackFor("LEVEL_UP", normal)).toEqual({ haptic: "success", sound: "level-up" });
  });
  it("gives distinct cues for badges and finished sessions", () => {
    expect(feedbackFor("BADGE", normal)).toEqual({ haptic: "success", sound: "badge" });
    expect(feedbackFor("SESSION_FINISHED", normal)).toEqual({ haptic: "medium", sound: "chime" });
  });
  it("mutes sound but keeps the haptic in silent mode", () => {
    expect(feedbackFor("LEVEL_UP", { ...normal, silent: true })).toEqual({
      haptic: "success",
      sound: "none",
    });
  });
  it("softens the haptic to a light tap under reduced motion", () => {
    expect(feedbackFor("LEVEL_UP", { ...normal, reduceMotion: true })).toEqual({
      haptic: "light",
      sound: "level-up",
    });
  });
  it("does nothing when both are suppressed", () => {
    expect(
      feedbackFor("BADGE", { silent: true, reduceMotion: true, hapticsEnabled: false }),
    ).toEqual({ haptic: "none", sound: "none" });
  });
});
