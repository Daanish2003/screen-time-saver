/**
 * Beast Mode emergency exit phrases: a new random phrase on every attempt, so it cannot be memorised or
 * pasted. Twin of the rules-engine `ExitPhrase` (the native exit screen is what shows and checks it).
 */
export const EXIT_PHRASE_WORDS = 5;

const WORDS = [
  "amber",
  "anchor",
  "arrow",
  "aspen",
  "badger",
  "banner",
  "birch",
  "breeze",
  "bridge",
  "candle",
  "canyon",
  "cedar",
  "cinder",
  "clover",
  "comet",
  "copper",
  "coral",
  "crane",
  "dawn",
  "delta",
  "ember",
  "falcon",
  "fern",
  "flint",
  "forest",
  "garnet",
  "glacier",
  "harbor",
  "hazel",
  "heron",
  "indigo",
  "island",
  "jasper",
  "juniper",
  "kettle",
  "lantern",
  "lichen",
  "lotus",
  "maple",
  "marble",
  "meadow",
  "mist",
  "nectar",
  "oak",
  "olive",
  "orchid",
  "otter",
  "pebble",
  "pine",
  "plume",
  "quartz",
  "raven",
  "reef",
  "river",
  "saffron",
  "sage",
  "sparrow",
  "summit",
  "thistle",
  "tundra",
  "velvet",
  "willow",
  "winter",
  "zephyr",
];

const pick = (random: () => number) => WORDS[Math.floor(random() * WORDS.length)]!;

/** [previous] is the last attempt's phrase; the new one is never equal to it. */
export function newExitPhrase(random: () => number = Math.random, previous?: string): string {
  const words = Array.from({ length: EXIT_PHRASE_WORDS }, () => pick(random));
  const phrase = words.join(" ");
  if (phrase !== previous) return phrase;
  // Same phrase again (only possible with a degenerate random source): change the first word.
  words[0] = WORDS[(WORDS.indexOf(words[0]!) + 1) % WORDS.length]!;
  return words.join(" ");
}
