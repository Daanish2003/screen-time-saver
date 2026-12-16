export interface GroupPreset {
  name: string;
  /** Well-known Android package names; only installed ones are used. */
  packages: string[];
}

export const GROUP_PRESETS: GroupPreset[] = [
  {
    name: "Social",
    packages: [
      "com.instagram.android",
      "com.facebook.katana",
      "com.twitter.android",
      "com.reddit.frontpage",
      "com.snapchat.android",
      "com.zhiliaoapp.musically",
      "com.linkedin.android",
      "com.pinterest",
    ],
  },
  {
    name: "Video",
    packages: [
      "com.google.android.youtube",
      "com.netflix.mediaclient",
      "tv.twitch.android.app",
      "com.amazon.avod.thirdpartyclient",
      "com.google.android.apps.youtube.music",
    ],
  },
  {
    name: "News",
    packages: ["com.google.android.apps.magazines", "com.nytimes.android", "flipboard.app"],
  },
  {
    name: "Games",
    packages: ["com.supercell.clashofclans", "com.king.candycrushsaga", "com.roblox.client"],
  },
];

export function presetMembers(preset: GroupPreset, installed: string[]): string[] {
  const have = new Set(installed);
  return preset.packages.filter((p) => have.has(p));
}

export interface Block {
  pkg: string;
  groupId: string | null;
}
export interface Group {
  id: string;
  name: string;
}
export interface BlocklistState {
  blocklist: Block[];
  groups: Group[];
}

/** Creates a Group and puts [members] in it, blocking any not yet blocked. A Block has at most one Group. */
export function applyPreset(
  state: BlocklistState,
  group: Group,
  members: string[],
): BlocklistState {
  if (members.length === 0) return state;
  const inGroup = new Set(members);
  const blocklist = state.blocklist.map((b) =>
    inGroup.has(b.pkg) ? { ...b, groupId: group.id } : b,
  );
  const have = new Set(blocklist.map((b) => b.pkg));
  for (const pkg of members) if (!have.has(pkg)) blocklist.push({ pkg, groupId: group.id });
  return { blocklist, groups: [...state.groups, group] };
}
