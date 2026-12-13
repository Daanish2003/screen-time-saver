import { NativeModule, requireNativeModule } from "expo";

declare class BlockerModule extends NativeModule<{}> {
  /** Replaces the Blocklist (Android package names). Mirrored to SharedPreferences. */
  setBlocklist(packages: string[]): void;
  getBlocklist(): string[];
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Queued Block events as "<epochMillis> <package> <OUTCOME> [reason]", oldest first. */
  getBlockEvents(): string[];
  /** Removes the first [count] queued events once they are safely stored. */
  removeBlockEvents(count: number): void;
  /** Focus Session / Beast Mode remove Continue from the block screen. */
  setMode(mode: "NORMAL" | "FOCUS" | "BEAST"): void;
}

export default requireNativeModule<BlockerModule>("Blocker");
