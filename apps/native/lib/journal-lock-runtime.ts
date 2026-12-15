/**
 * Device PIN or biometric prompt for the Journal lock. Uses expo-local-authentication when it is
 * installed in the build; without it the lock cannot be switched on (and nothing is half-locked).
 */
export type AuthResult = "ok" | "failed" | "unavailable";

interface LocalAuth {
  hasHardwareAsync(): Promise<boolean>;
  isEnrolledAsync(): Promise<boolean>;
  authenticateAsync(o: {
    promptMessage: string;
    disableDeviceFallback: boolean;
  }): Promise<{ success: boolean }>;
}

function module_(): LocalAuth | null {
  try {
    return require("expo-local-authentication") as LocalAuth;
  } catch {
    return null;
  }
}

export async function authenticate(reason: string): Promise<AuthResult> {
  const auth = module_();
  if (!auth) return "unavailable";
  try {
    if (!(await auth.hasHardwareAsync()) || !(await auth.isEnrolledAsync())) return "unavailable";
    const r = await auth.authenticateAsync({ promptMessage: reason, disableDeviceFallback: false });
    return r.success ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
