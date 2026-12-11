import { NativeModule, requireNativeModule } from "expo";

// SPIKE (throwaway)
declare class BlockerModule extends NativeModule<{}> {
  isServiceEnabled(): boolean;
  openAccessibilitySettings(): void;
  openAppDetails(): void;
  setConfig(blocklist: string[], mode: "overlay" | "launchApp" | "home"): void;
  getEvents(): string[];
  clearEvents(): void;
  grantPass(pkg: string, minutes: number): void;
  goHome(): void;
}

export default requireNativeModule<BlockerModule>("Blocker");
