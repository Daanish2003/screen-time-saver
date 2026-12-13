import { NativeModule, requireNativeModule } from "expo";

declare class BlockerModule extends NativeModule<{}> {
  /** Replaces the Blocklist (Android package names). Mirrored to SharedPreferences. */
  setBlocklist(packages: string[]): void;
  getBlocklist(): string[];
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Epoch millis of the service's last Heartbeat, or null if it never ran. */
  getHeartbeat(): number | null;
  isUsageAccessGranted(): boolean;
  openUsageAccessSettings(): void;
  showBlockingOffNotification(): void;
  cancelBlockingOffNotification(): void;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  /** Recorded Block outcomes as "<epochMillis> <package> <OUTCOME>", oldest first. */
  getBlockEvents(): string[];
}

export default requireNativeModule<BlockerModule>("Blocker");
