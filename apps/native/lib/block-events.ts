import { event, type BlockEventRow } from "./wire";

export type { BlockEventRow, BlockOutcome } from "./wire";

/** Parses a native queue line (versioned JSON, or the old "<epochMillis> <package> <OUTCOME> [reason]"). */
export const parseBlockEvent = (line: string): BlockEventRow | null => event.parse(line);
