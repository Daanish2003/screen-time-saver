import Blocker from "../modules/blocker";

export interface InstalledApp {
  pkg: string;
  label: string;
}

/** Launchable apps on the phone, sorted by name. */
export function loadInstalledApps(): InstalledApp[] {
  return Blocker.getInstalledApps().map((l) => {
    const [pkg, ...rest] = l.split("\t");
    return { pkg, label: rest.join("\t") || pkg };
  });
}
