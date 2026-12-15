import { createAudioPlayer, setAudioModeAsync } from "expo-audio";

import type { SoundCue } from "./feedback";
import { reporter } from "./log";

/** Short synthesized sounds (see scripts/generate-sounds.py); nothing is downloaded. */
const SOURCES: Record<Exclude<SoundCue, "none">, number> = {
  "level-up": require("../assets/sounds/level-up.wav"),
  badge: require("../assets/sounds/badge.wav"),
  chime: require("../assets/sounds/chime.wav"),
};

/**
 * Plays a reward sound. Whether to play at all is decided by feedbackFor (owner silent setting);
 * the device's silent mode is respected by not playing in silent mode and mixing with other audio.
 */
export function playSound(cue: SoundCue) {
  if (cue === "none") return;
  try {
    void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" });
    const player = createAudioPlayer(SOURCES[cue]);
    player.addListener("playbackStatusUpdate", (s) => {
      if (s.didJustFinish) player.remove();
    });
    player.play();
  } catch (e) {
    reporter("sound")(e);
  }
}
