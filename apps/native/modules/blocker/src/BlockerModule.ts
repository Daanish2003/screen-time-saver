import { NativeModule, requireNativeModule } from "expo";

declare class BlockerModule extends NativeModule<{}> {
  /** Replaces the Blocklist (Android package names). Mirrored to SharedPreferences. */
  setBlocklist(packages: string[]): void;
  getBlocklist(): string[];
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Recorded Block outcomes as "<epochMillis> <package> <OUTCOME>", oldest first. */
  getBlockEvents(): string[];
}

export default requireNativeModule<BlockerModule>("Blocker");
